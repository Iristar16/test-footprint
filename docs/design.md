# Test Footprint design

Goal: expose persistent filesystem side effects of test commands outside the repository,
especially accidental writes to actual user settings. Select paths explicitly, capture a
baseline, run argv without a shell, capture again, and report added/modified/deleted entries.

User authorized autonomous decisions and a new isolated directory. Existing files and
global configuration remain untouched. This is a fresh repository, not a worktree of an
existing project; creating one would change its Git metadata unnecessarily.

Alternatives considered: HAR response contract diffs; instruction scope diagnostics;
test side-effect reporting. We chose the last for concrete reports of real user-directory
pollution, small scope, and easy verification. Similar tools exist, notably agent-footprint;
we claim no originality or sandbox protection. See research.md for evidence and competitors.

Architecture: Node.js >=22, standard library only. Snapshot core + CLI + terminal/JSON/Markdown
formatters. Snapshots stay in memory. No config files, daemons, server, network, or installation
required. Explicit --watch is repeatable; watched roots may be absent to detect creation.
Directory entries, file content SHA-256, and symlink identity are compared. No symlink traversal.
Metadata-only changes (mtime, permissions, ownership), transient changes restored before the end,
and writes outside selected roots are out of scope. Concurrent processes can cause observed changes.

Snapshot failures must stop baseline execution or mark the final run incomplete. Bound scans
to 10000 entries and 256 MiB total file bytes by default; never silently skip oversized files.
Store no file contents or child logs. Reports identify roots by labels watch-1 etc and relative
paths. Relative filenames remain sensitive; inspect before sharing. No automatic deletion/rollback.

CLI: test-footprint --watch PATH [--watch PATH] [--format text|json|markdown] -- executable args.
Exit 0: complete, command success, no changes. 1: command failed. 2: command succeeded with changes.
3: invalid arguments, spawn/scan error, or incomplete evidence. JSON stdout is clean; child output
goes to stderr. Child cwd/env are inherited; it has normal access rights. CLI never changes HOME.
Allow an optional --allow relative/path prefix, applies to all roots, reports allowed changes
visibly but excludes them from exit 2. No glob syntax. Allow matching is exact path or descendant.

Validation: real filesystem fixtures including content edits with equal length, deletion,
absent roots, symlinks, scan limits, multi-root aggregation, failed commands, malformed CLI,
output channels, allow boundaries, filenames with terminal controls, and no outside writes.
