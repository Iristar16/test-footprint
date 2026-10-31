#!/usr/bin/env node
import path from 'node:path';
import { spawn } from 'node:child_process';
import { snapshot, diffSnapshots } from '../src/snapshot.js';
import { formatReport } from '../src/report.js';

const help = `Test Footprint — inspect what your tests leave behind.

Usage:
  test-footprint --watch PATH [--watch PATH] [--allow PATH] [--format FORMAT] -- executable args

  --watch PATH     Observe this file/directory (repeatable; may not yet exist).
  --allow PATH     Allow a relative path and descendants in every watched root.
                   Literal path, no globs. Allowed changes are still reported.
  --format FORMAT  text (default), json, or markdown.
  --help           Show this help.
  --version        Show the version.

Exit: 0 clean/allowed; 1 child failed; 2 unexpected changes; 3 invalid/incomplete.
Child stdout/stderr go to stderr. JSON stdout remains a single report.
No shell is added. On Windows, run node.exe directly or explicitly choose cmd.exe.
No writes are blocked or restored. Only persistent before/after changes are observed.
Default scan limits per root: 10000 entries and 256 MiB. Symlinks are not traversed.
`;

function parse(args) {
  const options = { roots: [], allow: [], format: 'text' };
  const separator = args.indexOf('--');
  if (separator < 0 || !args[separator + 1]) throw new Error('Supply a command after --. Use --help for examples.');
  options.command = args.slice(separator + 1);
  for (let i = 0; i < separator; i += 2) {
    const flag = args[i], value = args[i + 1];
    if (!['--watch', '--allow', '--format'].includes(flag)) throw new Error('Unknown option. Use --help for supported flags.');
    if (i + 1 >= separator || !value || value.startsWith('--')) throw new Error('Every option requires a value.');
    if (flag === '--watch') options.roots.push(path.resolve(value));
    if (flag === '--format') options.format = value;
    if (flag === '--allow') {
      const normalized = value.replace(/\\/g, '/').replace(/\/+$/, '');
      if (!normalized || path.posix.isAbsolute(normalized) || /^[a-z]:/i.test(normalized) || normalized.split('/').some(x => !x || x === '.' || x === '..')) throw new Error('--allow must be a nonempty relative path without . or .. segments.');
      options.allow.push(normalized);
    }
  }
  if (!options.roots.length) throw new Error('Select at least one --watch path; no implicit scanning is performed.');
  if (!['text', 'json', 'markdown'].includes(options.format)) throw new Error('Format must be text, json, or markdown.');
  const unique = new Set(options.roots.map(p => process.platform === 'win32' ? p.toLowerCase() : p));
  if (unique.size !== options.roots.length) throw new Error('Duplicate --watch roots are not supported.');
  return options;
}

function execute(argv) {
  return new Promise(resolve => {
    let started = false, spawnError;
    const child = spawn(argv[0], argv.slice(1), { shell: false, stdio: ['inherit', 2, 2] });
    const interrupt = () => child.kill('SIGINT');
    const terminate = () => child.kill('SIGTERM');
    process.on('SIGINT', interrupt);
    process.on('SIGTERM', terminate);
    child.once('spawn', () => { started = true; });
    child.once('error', e => { spawnError = e.code || 'SPAWN_ERROR'; });
    child.once('close', (exitCode, signal) => {
      process.removeListener('SIGINT', interrupt);
      process.removeListener('SIGTERM', terminate);
      resolve({ started, exitCode, signal, ...(spawnError ? { error: spawnError } : {}) });
    });
  });
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') { process.stdout.write(help); return 0; }
  if (args.length === 1 && args[0] === '--version') { process.stdout.write('0.1.0\n'); return 0; }
  let options;
  try { options = parse(args); }
  catch (error) { process.stderr.write(`Test Footprint: ${error.message}\n`); return 3; }
  const report = { schemaVersion: 1, status: 'complete', roots: options.roots.map((_, i) => `watch-${i + 1}`), command: { started: false, exitCode: null, signal: null }, changes: [], errors: [] };
  const before = [];
  for (let i = 0; i < options.roots.length; i++) {
    try { before.push(await snapshot(options.roots[i])); }
    catch (e) { report.errors.push(`Baseline scan failed for watch-${i + 1} (${e.code || 'SCAN_ERROR'}). Command was not run.`); break; }
  }
  if (!report.errors.length) {
    report.command = await execute(options.command);
    if (report.command.error) report.errors.push(`Command could not execute (${report.command.error}).`);
    for (let i = 0; i < options.roots.length; i++) {
      try {
        const after = await snapshot(options.roots[i]);
        for (const change of diffSnapshots(before[i], after)) {
          report.changes.push({ root: `watch-${i + 1}`, path: change.path, change: change.change, allowed: options.allow.some(p => change.path === p || change.path.startsWith(p + '/')) });
        }
      } catch (e) { report.errors.push(`Final scan failed for watch-${i + 1} (${e.code || 'SCAN_ERROR'}). Evidence is incomplete.`); }
    }
  }
  if (report.errors.length) report.status = 'incomplete';
  process.stdout.write(formatReport(report, options.format));
  if (report.errors.length) return 3;
  if (report.command.exitCode !== 0 || report.command.signal) return 1;
  return report.changes.some(x => !x.allowed) ? 2 : 0;
}

try { process.exitCode = await main(); }
catch { process.stderr.write('Test Footprint: unexpected operational error; evidence is incomplete.\n'); process.exitCode = 3; }
