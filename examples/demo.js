import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const project = fileURLToPath(new URL('../', import.meta.url));
const scratch = path.join(project, '.tmp');
await mkdir(scratch, { recursive: true });
const dir = await mkdtemp(path.join(scratch, 'demo-'));
try {
  await writeFile(path.join(dir, 'settings.json'), '{"theme":"dark"}');
  await writeFile(path.join(dir, 'keep.txt'), 'important synthetic fixture');
  console.log('Synthetic demo: a passing test silently changes its fake user state.\n');
  const script = `const fs=require('node:fs');
fs.writeFileSync('settings.json', '{"theme":"light"}');
fs.writeFileSync('test-backup.txt', 'synthetic data');
fs.unlinkSync('keep.txt');
console.error('Tests: 3 passed.');`;
  const result = spawnSync(process.execPath, [path.join(project, 'bin/test-footprint.js'), '--watch', dir, '--', process.execPath, '-e', script], { cwd: dir, encoding: 'utf8', timeout: 10000 });
  process.stdout.write(result.stdout || '');
  process.stderr.write(result.stderr || '');
  if (result.status !== 2) throw new Error('Demo did not detect the expected changes.');
  console.log('\nTest Footprint exit 2: the command passed, but its footprint needs review.');
  console.log('Only generated fixtures were used; the demo removes its own fixture directory.');
} finally {
  if (path.dirname(dir) !== scratch || !path.basename(dir).startsWith('demo-')) throw new Error('Refusing cleanup outside the generated demo directory.');
  await rm(dir, { recursive: true, force: true });
}
