import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';

function scanError(code, message) {
  return Object.assign(new Error(message), { code });
}

function sameIdentity(before, after) {
  return before.dev === after.dev && before.ino === after.ino
    && (before.mode & 0o170000n) === (after.mode & 0o170000n);
}

function assertUnchanged(before, after) {
  if (!sameIdentity(before, after) || before.size !== after.size
      || before.mtimeNs !== after.mtimeNs || before.ctimeNs !== after.ctimeNs) {
    throw scanError('ERR_SNAPSHOT_CHANGED', 'An entry changed while it was being scanned.');
  }
}

async function readAncestors(root) {
  const parents = [];
  for (let parent = path.dirname(root); parent !== root; parent = path.dirname(parent)) {
    parents.push(parent);
    if (path.dirname(parent) === parent) break;
  }
  const ancestors = [];
  for (const filename of parents.reverse()) {
    let stat;
    try {
      stat = await fs.lstat(filename, { bigint: true });
    } catch (error) {
      if (error.code === 'ENOENT') return { ancestors, missing: true };
      throw error;
    }
    if (stat.isSymbolicLink()) {
      throw scanError('ERR_SNAPSHOT_SYMLINK_ANCESTOR', 'A watched path has a symbolic-link ancestor.');
    }
    if (!stat.isDirectory()) {
      throw scanError('ENOTDIR', 'A watched path has a non-directory ancestor.');
    }
    ancestors.push({ filename, stat });
  }
  return { ancestors, missing: false };
}

async function assertAncestors(ancestors) {
  for (const { filename, stat } of ancestors) {
    const current = await fs.lstat(filename, { bigint: true });
    if (current.isSymbolicLink() || !sameIdentity(stat, current)) {
      throw scanError('ERR_SNAPSHOT_CHANGED', 'A directory ancestor changed during the scan.');
    }
  }
}

/** Capture persistent entries only; this is a bounded observation, not an atomic sandbox. */
export async function snapshot(root, { maxEntries = 10000, maxBytes = 268435456 } = {}) {
  if (!Number.isSafeInteger(maxEntries) || maxEntries < 1) {
    throw new RangeError('maxEntries must be a positive safe integer.');
  }
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 0) {
    throw new RangeError('maxBytes must be a nonnegative safe integer.');
  }
  if (typeof root !== 'string' || root.length === 0) {
    throw new TypeError('A nonempty watched path is required.');
  }
  const absoluteRoot = path.resolve(root);
  const { ancestors, missing } = await readAncestors(absoluteRoot);
  const entries = {};
  if (missing) return { entries };
  let initial;
  try {
    initial = await fs.lstat(absoluteRoot, { bigint: true });
  } catch (error) {
    if (error.code === 'ENOENT') return { entries };
    throw error;
  }
  let count = 0;
  let bytes = 0;

  async function visit(filename, relative, stat, directoryChain) {
    if (++count > maxEntries) {
      throw scanError('ERR_SNAPSHOT_LIMIT', 'The snapshot entry limit was exceeded.');
    }
    await assertAncestors(directoryChain);
    let entry;
    if (stat.isSymbolicLink()) {
      entry = { type: 'symlink', target: await fs.readlink(filename) };
    } else if (stat.isDirectory()) {
      entry = { type: 'directory' };
      const directory = await fs.opendir(filename);
      const childrenChain = [...directoryChain, { filename, stat }];
      for await (const child of directory) {
        await assertAncestors(childrenChain);
        const childPath = path.join(filename, child.name);
        const childRelative = relative === '.' ? child.name : `${relative}/${child.name}`;
        await visit(childPath, childRelative, await fs.lstat(childPath, { bigint: true }), childrenChain);
      }
    } else if (stat.isFile()) {
      if (stat.size > BigInt(maxBytes - bytes)) {
        throw scanError('ERR_SNAPSHOT_LIMIT', 'The snapshot total file-byte limit was exceeded.');
      }
      const size = Number(stat.size);
      const flags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0);
      const handle = await fs.open(filename, flags);
      try {
        assertUnchanged(stat, await handle.stat({ bigint: true }));
        const hash = createHash('sha256');
        const buffer = Buffer.allocUnsafe(Math.min(65536, size));
        let offset = 0;
        while (offset < size) {
          const { bytesRead } = await handle.read(buffer, 0, Math.min(buffer.length, size - offset), offset);
          if (bytesRead === 0) {
            throw scanError('ERR_SNAPSHOT_CHANGED', 'A file was truncated during the scan.');
          }
          hash.update(buffer.subarray(0, bytesRead));
          offset += bytesRead;
        }
        assertUnchanged(stat, await handle.stat({ bigint: true }));
        bytes += size;
        entry = { type: 'file', size, sha256: hash.digest('hex') };
      } finally {
        await handle.close();
      }
    } else {
      throw scanError('ERR_SNAPSHOT_UNSUPPORTED', 'A watched entry is not a directory, regular file or symbolic link.');
    }
    await assertAncestors(directoryChain);
    assertUnchanged(stat, await fs.lstat(filename, { bigint: true }));
    Object.defineProperty(entries, relative, { value: entry, enumerable: true, writable: true, configurable: true });
  }

  await visit(absoluteRoot, '.', initial, ancestors);
  return { entries };
}

function sameEntry(before, after) {
  if (before.type !== after.type) return false;
  if (before.type === 'file') return before.size === after.size && before.sha256 === after.sha256;
  if (before.type === 'symlink') return before.target === after.target;
  return true;
}

export function diffSnapshots(before, after) {
  const names = [...new Set([...Object.keys(before.entries), ...Object.keys(after.entries)])].sort();
  const changes = [];
  for (const name of names) {
    const existed = Object.hasOwn(before.entries, name);
    const exists = Object.hasOwn(after.entries, name);
    if (!existed) {
      changes.push({ path: name, change: 'added', after: after.entries[name] });
    } else if (!exists) {
      changes.push({ path: name, change: 'deleted', before: before.entries[name] });
    } else if (!sameEntry(before.entries[name], after.entries[name])) {
      changes.push({ path: name, change: 'modified', before: before.entries[name], after: after.entries[name] });
    }
  }
  return changes;
}
