# Contributing

Test Footprint observes persistent changes in explicitly selected directories around a command. Keep contributions focused on that job.

## Local development

Use Node.js 22 or newer. No package install or build step is needed.

```sh
npm test
npm run demo
```

On systems where running npm directly is inconvenient, use the package scripts' underlying Node commands:

```sh
node --test test/*.test.js
node examples/demo.js
```

Create all test fixtures inside the project's `.tmp/`. Never test by modifying real home directories, application settings, shared mounts, or production data. Resolve and check cleanup targets before removing fixtures. Test symlink behavior using contained temporary targets; do not follow links into user data.

## Changes and verification

1. Describe the concrete behavior being fixed or added.
2. Add a focused regression test where behavior changes. Prefer real filesystem and subprocess fixtures over mocks of the implementation.
3. Run `npm test` and the contained demo. State your OS and Node version; do not infer cross-platform success from one local run.
4. Update both README languages when commands, limits, output, or exit semantics change.

Keep zero runtime dependencies. Do not add implicit directory scans, telemetry, automatic cleanup or rollback, or implicit shell execution. Preserve incomplete-observation errors: a skipped or unreadable path must not become a clean result.

Reports must not expose file contents, content hashes, link targets, absolute watch roots, or command arguments. Test unusual filenames and keep machine-readable stdout separate from child logs. Relative paths are still sensitive, so avoid real customer data in fixtures and examples.

## Pull requests and issues

Provide a small synthetic reproduction, expected behavior, observed output, and verification results. Review reports before attaching them; child logs may contain secrets. Explain limitations and tradeoffs directly. See [SECURITY.md](SECURITY.md) for sensitive reports and [docs/design.md](docs/design.md) for the current scope.

CI is configured to run `npm test` on Windows, Linux, and macOS with Node.js 22 and 24. The workflow does not publish packages.
