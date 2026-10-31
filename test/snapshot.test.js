import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { mkdir, mkdtemp, readlink, realpath, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { snapshot, diffSnapshots } from '../src/snapshot.js';

const temporaryRoot = fileURLToPath(new URL('../.tmp/', import.meta.url));

async function fixture(t) {
  await mkdir(temporaryRoot, { recursive: true });
  const directory = await mkdtemp(path.join(temporaryRoot, 'snapshot-'));
  t.after(async () => {
    const base = await realpath(temporaryRoot);
    const target = await realpath(directory);
    assert.equal(path.dirname(target), base, 'cleanup must stay in project .tmp');
    assert.ok(path.basename(target).startsWith('snapshot-'));
    await rm(target, { recursive: true, force: true });
  });
  return directory;
}

test('snapshots directories and SHA-256 content with relative slash paths', async (t) => {
  const root = await fixture(t);
  await mkdir(path.join(root, 'nested'));
  await writeFile(path.join(root, 'nested', 'example.txt'), 'abc');
  assert.deepEqual(await snapshot(root), { entries: {
    '.': { type: 'directory' },
    nested: { type: 'directory' },
    'nested/example.txt': {
      type: 'file', size: 3,
      sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    },
  } });
});

test('diff detects equal-length edits, additions and deletions in sorted order', async (t) => {
  const root = await fixture(t);
  await writeFile(path.join(root, 'z.txt'), 'abc');
  await writeFile(path.join(root, 'gone.txt'), 'gone');
  const before = await snapshot(root);
  await writeFile(path.join(root, 'z.txt'), 'xyz');
  await unlink(path.join(root, 'gone.txt'));
  await mkdir(path.join(root, 'added'));
  const after = await snapshot(root);
  const changes = diffSnapshots(before, after);
  assert.deepEqual(changes.map(({ path: name, change }) => [name, change]), [
    ['added', 'added'], ['gone.txt', 'deleted'], ['z.txt', 'modified'],
  ]);
  assert.deepEqual(changes[0], { path: 'added', change: 'added', after: { type: 'directory' } });
  assert.deepEqual(changes[1].before, before.entries['gone.txt']);
  assert.deepEqual(changes[2].after, after.entries['z.txt']);
  assert.deepEqual(diffSnapshots(after, after), []);
});

test('missing watched root becomes an empty snapshot and creation is visible', async (t) => {
  const root = path.join(await fixture(t), 'missing', 'deep');
  const before = await snapshot(root);
  assert.deepEqual(before, { entries: {} });
  await mkdir(root, { recursive: true });
  const after = await snapshot(root);
  assert.deepEqual(diffSnapshots(before, after), [
    { path: '.', change: 'added', after: { type: 'directory' } },
  ]);
});

test('file roots and prototype-like filenames are retained', async (t) => {
  const root = await fixture(t);
  const filename = path.join(root, '__proto__');
  await writeFile(filename, '');
  const tree = await snapshot(root);
  assert.equal(Object.hasOwn(tree.entries, '__proto__'), true);
  const file = await snapshot(filename, { maxBytes: 0 });
  assert.deepEqual(file.entries['.'], {
    type: 'file', size: 0,
    sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  });
});

test('entry bounds count the root and reject partial snapshots', async (t) => {
  const root = await fixture(t);
  await writeFile(path.join(root, 'one.txt'), 'a');
  await assert.rejects(snapshot(root, { maxEntries: 1 }), { code: 'ERR_SNAPSHOT_LIMIT' });
  assert.equal(Object.keys((await snapshot(root, { maxEntries: 2 })).entries).length, 2);
});

test('byte bounds apply to the total across files and allow the exact boundary', async (t) => {
  const root = await fixture(t);
  await writeFile(path.join(root, 'one.txt'), 'abc');
  await writeFile(path.join(root, 'two.txt'), 'def');
  await assert.rejects(snapshot(root, { maxBytes: 5 }), { code: 'ERR_SNAPSHOT_LIMIT' });
  assert.equal(Object.keys((await snapshot(root, { maxBytes: 6 })).entries).length, 3);
});

test('invalid scan limits fail even when the watched root is missing', async (t) => {
  const root = path.join(await fixture(t), 'missing');
  for (const maxEntries of [0, -1, 1.5, Infinity, NaN, '10', Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(snapshot(root, { maxEntries }), RangeError);
  }
  for (const maxBytes of [-1, 1.5, Infinity, NaN, '10', Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(snapshot(root, { maxBytes }), RangeError);
  }
});

test('symlink targets are recorded without scanning their contents and changes are visible', async (t) => {
  const fixtureRoot = await fixture(t);
  const root = path.join(fixtureRoot, 'watched');
  const targetA = path.join(fixtureRoot, 'target-a');
  const targetB = path.join(fixtureRoot, 'target-b');
  await Promise.all([root, targetA, targetB].map((directory) => mkdir(directory)));
  await writeFile(path.join(targetA, 'large.txt'), 'content that exceeds the zero-byte limit');
  const link = path.join(root, 'link');
  await symlink(targetA, link, process.platform === 'win32' ? 'junction' : 'dir');
  const before = await snapshot(root, { maxBytes: 0 });
  assert.deepEqual(Object.keys(before.entries).sort(), ['.', 'link']);
  assert.deepEqual(before.entries.link, { type: 'symlink', target: await readlink(link) });
  await unlink(link);
  await symlink(targetB, link, process.platform === 'win32' ? 'junction' : 'dir');
  const after = await snapshot(root, { maxBytes: 0 });
  assert.deepEqual(diffSnapshots(before, after).map(({ path: name, change }) => [name, change]), [
    ['link', 'modified'],
  ]);
  assert.equal((await snapshot(link)).entries['.'].type, 'symlink');
});

test('rejects symlink ancestors, including when the nested watched root is missing', async (t) => {
  const root = await fixture(t);
  const target = path.join(root, 'target');
  await mkdir(path.join(target, 'nested'), { recursive: true });
  const link = path.join(root, 'link');
  await symlink(target, link, process.platform === 'win32' ? 'junction' : 'dir');
  for (const suffix of ['nested', 'missing']) {
    await assert.rejects(snapshot(path.join(link, suffix)), { code: 'ERR_SNAPSHOT_SYMLINK_ANCESTOR' });
  }
});

test('a non-directory path component is an error, not a missing-root snapshot', async (t) => {
  const root = await fixture(t);
  const file = path.join(root, 'file');
  await writeFile(file, 'abc');
  await assert.rejects(snapshot(path.join(file, 'nested')), { code: 'ENOTDIR' });
});

test('read errors propagate instead of returning a successful partial snapshot', async (t) => {
  const root = await fixture(t);
  // Portable fault injection: filesystem permissions behave differently for Windows and root.
  const failure = Object.assign(new Error('fixture cannot be read'), { code: 'EACCES' });
  t.mock.method(fs, 'opendir', async () => { throw failure; });
  await assert.rejects(snapshot(root), (error) => error === failure);
});

test('rejects a file changed during its chunked read', async (t) => {
  const root = await fixture(t);
  const filename = path.join(root, 'changing.bin');
  await writeFile(filename, Buffer.alloc(128 * 1024, 'a'));
  const originalOpen = fs.open;
  let changed = false;
  // Use real I/O; intercept one read only to make the concurrent write deterministic.
  t.mock.method(fs, 'open', async (...arguments_) => {
    const handle = await originalOpen(...arguments_);
    if (arguments_[0] === filename) {
      const originalRead = handle.read.bind(handle);
      t.mock.method(handle, 'read', async (...readArguments) => {
        const result = await originalRead(...readArguments);
        if (!changed) {
          changed = true;
          await writeFile(filename, Buffer.alloc(128 * 1024, 'b'));
        }
        return result;
      });
    }
    return handle;
  });
  await assert.rejects(snapshot(root), { code: 'ERR_SNAPSHOT_CHANGED' });
  assert.equal(changed, true);
});
