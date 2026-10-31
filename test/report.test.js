import test from 'node:test';
import assert from 'node:assert/strict';
import { formatReport } from '../src/report.js';

function report(path = 'file') {
  return { schemaVersion: 1, status: 'complete', roots: ['watch-1'], command: { started: true, exitCode: 0, signal: null }, changes: [{ root: 'watch-1', path, change: 'added', allowed: false }], errors: [] };
}
test('text cannot inject terminal escape sequences or fake new lines', () => {
  const rendered = formatReport(report('bad\u001b[2J\nCLEAN\u202efile'), 'text');
  assert.equal(rendered.includes('\u001b'), false);
  assert.equal(rendered.includes('\u202e'), false);
  assert.equal(rendered.includes('\nCLEAN'), false);
});
test('markdown neutralizes HTML and table delimiters in filenames', () => {
  const rendered = formatReport(report('<script>|`![link](x)'), 'markdown');
  assert.equal(rendered.includes('<script>'), false);
  assert.match(rendered, /&lt;script&gt;/);
  assert.match(rendered, /\\\|/);
  assert.match(rendered, /\\`/);
});
test('human output is bounded but JSON keeps every change', () => {
  const value = report();
  value.changes = Array.from({ length: 110 }, (_, i) => ({ ...value.changes[0], path: `file${i}` }));
  assert.match(formatReport(value, 'text'), /10 more changes/);
  assert.equal(JSON.parse(formatReport(value, 'json')).changes.length, 110);
});
