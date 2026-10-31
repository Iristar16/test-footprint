import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const project = fileURLToPath(new URL('../', import.meta.url));
const cli = path.join(project, 'bin/test-footprint.js');
async function fixture(t) {
  const parent = path.join(project, '.tmp');
  await mkdir(parent, { recursive: true });
  const dir = await mkdtemp(path.join(parent, 'cli-'));
  t.after(async () => { assert.equal(path.dirname(dir), parent); await rm(dir, { recursive: true, force: true }); });
  return dir;
}
function run(args, cwd) {
  return spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8', timeout: 15000 });
}
function command(code) { return ['--', process.execPath, '-e', code]; }
function json(watch, code, extras = []) { return ['--watch', watch, '--format', 'json', ...extras, ...command(code)]; }

test('clean command returns complete evidence and exit zero', async t => {
  const dir = await fixture(t);
  const result = run(json(dir, ''), dir);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.status, 'complete');
  assert.equal(report.command.exitCode, 0);
  assert.deepEqual(report.changes, []);
});
test('successful test with persistent write exits two and does not delete it', async t => {
  const dir = await fixture(t);
  const result = run(json(dir, "require('node:fs').writeFileSync('leak.txt','SECRET_PAYLOAD')"), dir);
  assert.equal(result.status, 2, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.deepEqual(report.changes.map(x => [x.root, x.path, x.change, x.allowed]), [['watch-1', 'leak.txt', 'added', false]]);
  assert.equal(await readFile(path.join(dir, 'leak.txt'), 'utf8'), 'SECRET_PAYLOAD');
  assert.equal(result.stdout.includes('SECRET_PAYLOAD'), false);
  assert.equal(result.stdout.includes(dir), false);
});
test('child stdout goes to stderr and cannot corrupt JSON', async t => {
  const dir = await fixture(t);
  const result = run(json(dir, "console.log('CHILD_LOG');console.error('CHILD_ERROR')"), dir);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).status, 'complete');
  assert.match(result.stderr, /CHILD_LOG/);
  assert.match(result.stderr, /CHILD_ERROR/);
});
test('failure preserves child exit code while still finding changes', async t => {
  const dir = await fixture(t);
  const result = run(json(dir, "require('node:fs').writeFileSync('leftover','x');process.exit(7)"), dir);
  assert.equal(result.status, 1, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.command.exitCode, 7);
  assert.equal(report.changes[0].path, 'leftover');
});
test('missing watched directory can be created by the command', async t => {
  const dir = await fixture(t);
  const result = run(json(path.join(dir, 'new-state'), "require('node:fs').mkdirSync('new-state')"), dir);
  assert.equal(result.status, 2, result.stderr);
  assert.equal(JSON.parse(result.stdout).changes[0].path, '.');
});
test('allow prefix does not allow similar sibling and remains visible', async t => {
  const dir = await fixture(t);
  const code = "const f=require('node:fs');f.mkdirSync('cache');f.writeFileSync('cache/ok','x');f.writeFileSync('cache-secret','x')";
  const result = run(json(dir, code, ['--allow', 'cache']), dir);
  assert.equal(result.status, 2, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.changes.find(x => x.path === 'cache/ok').allowed, true);
  assert.equal(report.changes.find(x => x.path === 'cache-secret').allowed, false);
});
test('only allowed changes return zero', async t => {
  const dir = await fixture(t);
  const result = run(json(dir, "require('node:fs').writeFileSync('expected','x')", ['--allow', 'expected']), dir);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).changes[0].allowed, true);
});
test('invalid arguments never run a child', async t => {
  const dir = await fixture(t);
  for (const args of [[], ['--watch', dir, '--typo'], ['--watch', dir, '--allow', '../x'], ['--watch', dir, '--format', 'xml']]) {
    const result = run([...args, ...command("require('node:fs').writeFileSync('bad','x')")], dir);
    assert.equal(result.status, 3, result.stderr);
  }
  await assert.rejects(readFile(path.join(dir, 'bad')), { code: 'ENOENT' });
});
test('argv remains literal and spaces work without a shell', async t => {
  const dir = await fixture(t);
  const code = "if(process.argv[1] !== 'a & echo bad')process.exit(9)";
  const result = run(['--watch', dir, '--format', 'json', ...command(code), 'a & echo bad'], dir);
  assert.equal(result.status, 0, result.stderr);
});
test('spawn failure is incomplete, never clean', async t => {
  const dir = await fixture(t);
  const result = run(['--watch', dir, '--format', 'json', '--', 'test-footprint-missing-executable-982'], dir);
  assert.equal(result.status, 3);
  const report = JSON.parse(result.stdout);
  assert.equal(report.status, 'incomplete');
  assert.equal(report.command.started, false);
});
test('baseline errors prevent child execution and keep reports anonymous', async t => {
  const dir = await fixture(t);
  await writeFile(path.join(dir, 'not-a-directory'), 'x');
  const result = run(json(path.join(dir, 'not-a-directory', 'child'), "require('node:fs').writeFileSync('must-not-run','x')"), dir);
  assert.equal(result.status, 3, result.stderr);
  assert.equal(JSON.parse(result.stdout).command.started, false);
  assert.equal(result.stdout.includes(dir), false);
  await assert.rejects(readFile(path.join(dir, 'must-not-run')), { code: 'ENOENT' });
});
test('failed final scan is incomplete even if command succeeded', async t => {
  const dir = await fixture(t);
  await mkdir(path.join(dir, 'state'));
  await writeFile(path.join(dir, 'state', 'leaf'), 'x');
  const code = "const f=require('node:fs');f.unlinkSync('state/leaf');f.rmdirSync('state');f.writeFileSync('state','x')";
  const result = run(json(path.join(dir, 'state', 'leaf'), code), dir);
  assert.equal(result.status, 3, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.command.exitCode, 0);
  assert.equal(report.status, 'incomplete');
  assert.match(report.errors[0], /Final scan failed/);
});
test('multiple roots use stable anonymous labels', async t => {
  const dir = await fixture(t);
  await mkdir(path.join(dir, 'one'));
  await mkdir(path.join(dir, 'two'));
  const result = run(json(path.join(dir, 'one'), "const f=require('node:fs');f.writeFileSync('one/a','1');f.writeFileSync('two/b','2')", ['--watch', path.join(dir, 'two')]), dir);
  assert.equal(result.status, 2, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).changes.map(x => x.root), ['watch-1', 'watch-2']);
});
test('human and markdown reports escape untrusted filenames', async t => {
  const dir = await fixture(t);
  await writeFile(path.join(dir, 'old'), 'x');
  const result = run(['--watch', dir, '--format', 'markdown', ...command("require('node:fs').unlinkSync('old')")], dir);
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stdout, /deleted/);
  assert.match(result.stdout, /old/);
  assert.equal(result.stdout.includes(dir), false);
});
