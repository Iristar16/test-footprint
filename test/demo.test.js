import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('self-contained demo catches pollution and succeeds as a demonstration', () => {
  const result = spawnSync(process.execPath, ['examples/demo.js'], { cwd: fileURLToPath(new URL('../', import.meta.url)), encoding: 'utf8', timeout: 15000 });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /modified/);
  assert.match(result.stdout, /added/);
  assert.match(result.stdout, /deleted/);
  assert.match(result.stdout, /exit 2/);
});
