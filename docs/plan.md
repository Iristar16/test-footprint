# Test Footprint Implementation Plan

Goal: runnable offline CLI with meaningful side-effect detection and open-source handoff.
Architecture: src/snapshot.js + src/report.js + bin/test-footprint.js. Node 22+ stdlib only.
Spec: design.md. Existing files outside this new directory must not change.

1. Snapshot core: tests first, observe RED, implement `snapshot(root, options)` returning
   `{entries: object}` keyed by slash-separated relative paths including `.` for root.
   Values: `{type:'directory'}` / `{type:'file',size,sha256}` / `{type:'symlink',target}`.
   Missing root => empty entries. Errors/limits throw. `diffSnapshots(before, after)` yields
   sorted `{path,change:'added'|'modified'|'deleted',before?,after?}`. Validate with real fixtures.
2. CLI: tests first, execute argv with spawn(shell:false), snapshot before/after even when child
   fails, validate all flags before execution, stdout machine report/stderr child logs, preserve
   command exit status inside report, documented tool exit precedence. Verify through subprocesses.
3. Reports, demo, docs: bounded human output, JSON and Markdown without contents/hashes/link targets;
   no absolute root names or command argv exported. Synthetic demo writes only within project .tmp.
4. Independent review, correct material defects with regression tests; run entire suite, demo,
   pack dry run and package smoke test. Initialize independent codex branch and commit sources.

Review focus: symlinks/junctions, scan errors masquerading as success, argv shell injection,
child exit failures, privacy/terminal escapes, scope of fixture cleanup.
