# Verification record — 2026-10-31

Implementation followed the Karpathy principles in AGENTS.md: explicit scope, standard-library
implementation, no unrelated edits, testable outcomes. This is a fresh isolated repository.

- Snapshot behavior was tested RED against empty exports, then GREEN with 12 real filesystem tests.
- CLI integration and the contained demo were tested RED before implementation, then GREEN.
- Entire suite: `node --test test/*.test.js` — 30 passed, 0 failed, 0 skipped on Windows / Node 25.2.1.
- Packaged source smoke: extract the npm tarball into project-local scratch, run the packaged CLI
  help and packaged demo — both exited 0. The demo detected three changes and CLI exit 2 as expected.
- Fresh independent reviewer read implementation, tests, demo, docs and CI; reran all 30 tests;
  reported no material findings. No deferred findings.
- CI config includes Node 22/24 on Windows/Linux/macOS. Hosted results are available in GitHub Actions;
  this record does not pre-claim those results.

Decisions: byte/entry limits fail instead of silently skipping; CLI reports omit hashes and file
contents; no automatic rollback; static symlink ancestors rejected. Filesystem scans are not atomic
and do not attribute changes to a process. Detached child descendants may outlive final observation.
