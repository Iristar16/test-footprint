# Test Footprint

See what a test command leaves behind in explicitly watched directories.

[简体中文](README.zh-CN.md)

```sh
git clone https://github.com/Iristar16/test-footprint.git
cd test-footprint
node examples/demo.js
```

```text
Tests: 3 passed.
Test Footprint: complete | command exit 0 | 3 unexpected changes
CHECK deleted  watch-1 / keep.txt
CHECK modified watch-1 / settings.json
CHECK added    watch-1 / test-backup.txt
```

The command passed. The footprint did not. No account, API key, or dependency install needed.

Tests can pass while writing fixtures into real application settings or data directories. Test Footprint snapshots the paths you choose, runs your command, and reports persistent filesystem changes. It works with coding agents, ordinary terminals, and CI.

It is an observer: it does not isolate the command, prevent writes, restore files, or establish which process caused a change.

## Try the contained demo

Requires **Node.js 22 or newer**. There are no runtime dependencies, build steps, or required package installs. From this checkout:

```sh
npm run demo
```

The synthetic demo writes its fixtures only under this project's `.tmp/`. It does not use your real application settings or change your home-directory environment variables. You can also run it directly:

```sh
node examples/demo.js
```

## Run a command

Choose a directory whose state should stay unchanged during your tests. Relative watch paths resolve from the current working directory.

```sh
node bin/test-footprint.js --watch ./app-state -- node --test
```

The watched root can be absent before execution, so creating a new directory is detectable. The command inherits your current working directory, environment, and normal access rights. Test Footprint does not rewrite `HOME`, `USERPROFILE`, or application configuration.

Watch multiple roots and produce a report for an agent or CI:

```sh
node bin/test-footprint.js --watch ./app-state --watch ./test-state --format json -- node --test
node bin/test-footprint.js --watch ./app-state --format markdown -- node --test
```

Reports go to stdout. Child stdout and stderr both go to stderr, keeping JSON stdout parseable. Child output is not scrubbed and may contain secrets. Review it separately before sharing.

Text and Markdown show at most 100 changes, with an omission count when needed. Use `--format json` for the full change list.

### Allow expected changes

```sh
node bin/test-footprint.js --watch ./app-state --allow cache -- node --test
```

`--allow cache` matches `cache` and descendants such as `cache/index.json`; it does not match `cache-old`. Repeat `--allow` for additional paths. These are relative paths, **not glob patterns**, and each applies to every watched root. Allowed changes remain visible in the report but do not trigger exit code 2.

### Windows commands

The command after `--` is an executable plus arguments, launched with `shell: false`. Shell syntax such as pipes, redirects, and `&&` is not interpreted by Test Footprint. Direct executables such as `node --test` are the simplest portable choice.

Windows `npm.cmd` needs a command interpreter. To run an npm script as the child, explicitly choose one:

```powershell
node bin/test-footprint.js --watch ./app-state -- cmd.exe /d /s /c npm test
```

Here you are explicitly invoking `cmd.exe`; Test Footprint does not add a shell automatically. Use only a command string you intend to execute. Running `npm test` or `npm run demo` directly in your own terminal is separate from wrapping it as the child process.

## CLI contract

```text
node bin/test-footprint.js --watch PATH [--watch PATH ...]
  [--format text|json|markdown] [--allow RELATIVE_PATH ...]
  -- EXECUTABLE [ARGUMENTS ...]
```

At least one `--watch` is required. The default format is `text`.

| Exit | Meaning |
| --- | --- |
| `0` | Observation completed, child succeeded, and no disallowed changes were found. |
| `1` | Observation completed, but the child failed. Changes are still reported. |
| `2` | Observation completed and the child succeeded, but disallowed changes were found. |
| `3` | Invalid input, failure to start the child, or incomplete observation, including scan errors. |

Incomplete observation takes precedence over child failure; child failure takes precedence over detected changes. A baseline scan failure prevents command execution. An allowed change can appear in a successful report.

## What is compared

- Files: size and SHA-256 of their contents, held in memory for comparison.
- Directories: existence and entry type, including empty directories.
- Symbolic links: link identity, without traversing their targets.

If the watched root itself is a symbolic link, only that link is observed. A watch path with a symbolic-link ancestor is rejected; choose the real directory path instead. For example, macOS commonly links `/tmp` to `/private/tmp`, so a watched path under `/tmp` needs its real path. The same rule applies to directory links recognized as symbolic links by Node.js.

Reports use labels such as `watch-1` and paths relative to each watched root. They omit absolute watch paths, file contents, hashes, link targets, and command arguments. The root itself is represented by `.`. Filenames can still reveal private information; inspect reports before sharing. Snapshot hashes are comparison data, not an authenticity attestation.

Default scan limits are **10,000 entries and 256 MiB of file data per watched root per snapshot**. An unreadable path or exceeded limit makes observation incomplete; it is not silently skipped. Select a smaller directory if a limit is exceeded.

## Boundaries

- Only explicitly selected roots are scanned. No implicit home-directory scan occurs.
- Before/after snapshots miss temporary changes reverted before the final scan. A scan is not an atomic filesystem snapshot.
- Other processes can change watched paths during the same interval. The report records observations, not causation.
- The final scan begins after the direct child exits. Detached descendants are not automatically terminated and may continue writing after that scan.
- Permission, ownership, and timestamp-only changes are outside the comparison.
- A clean report does not establish that a test is correct, safe, or isolated.
- Test Footprint makes no network requests itself. The child command retains its ordinary network and filesystem access.

For write isolation, use an appropriate sandbox or test fixture strategy. For backup or rollback, use a tool designed for that purpose.

## Development

```sh
npm test
npm run demo
```

Tests use real filesystem and subprocess fixtures under this project's `.tmp/`. CI is configured for Node.js 22 and 24 on Windows, Linux, and macOS; see [the workflow](.github/workflows/ci.yml). Configuration is not a claim that a hosted CI run has completed.

Read [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md), and the [design](docs/design.md).

## Why this exists

Two concrete reports informed the scope: [tests wrote to a real NAS despite passing](https://github.com/anthropics/claude-code/issues/60835), and [gstack tests left directories in a developer's real state root](https://github.com/garrytan/gstack/issues/3162).

Similar tools exist. [Agent Footprint](https://github.com/Amossse/agent-footprint) also wraps commands with filesystem snapshots; [pyfakefs](https://github.com/pytest-dev/pyfakefs) provides a fake filesystem for Python tests. This project focuses on a small, explicit test-side-effect check with no runtime dependencies. It claims neither a new category nor comprehensive protection. See [research notes](docs/research.md) for alternatives and evidence.

Source-available under the [MIT + NO ANTHROPIC License (MITNA-1.0)](LICENSE) for the project's original work. This is not an OSI-approved open-source license. Rights already granted under the [previous MIT license](https://github.com/Iristar16/test-footprint/blob/29b592ed9508569f72e3328cd2ab05275bcb21fa/LICENSE) are unaffected.
