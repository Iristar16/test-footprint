# Security and privacy

Test Footprint is an observation tool, not a sandbox, backup, or access-control boundary. A command launched through it has the same environment and ordinary permissions as a direct invocation. It can modify files outside watched paths and use the network.

## Data handling

The tool reads file contents to compute in-memory hashes. It compares symbolic links without traversing their targets. It does not persist snapshots, file contents, hashes, or child logs itself.

A symbolic link selected as the watched root is observed as a link, not as its target directory. A symbolic-link ancestor causes the scan to fail; use the real path when needed. This avoids intentionally following a directory link while establishing the observation scope, but does not make scanning a hostile, concurrently mutated filesystem a security boundary.

Reports contain watch labels, relative paths, change classifications, and run results. They omit absolute watch roots, file contents, hashes, symbolic-link targets, and command arguments. Relative filenames can still disclose information. Inspect exported reports before sharing them.

Child stdout and stderr are forwarded to stderr without redaction. They may expose credentials or other private data. Capturing or redirecting that stream is your responsibility; do not treat it as a sanitized report.

The tool has no telemetry, network service, or runtime dependencies. These statements describe Test Footprint itself, not the command it runs.

## Observation limits

Only selected roots are observed. A before/after scan is not atomic and can miss writes later reverted, activity outside scope, or content changes hidden by concurrent mutation. It cannot attribute changes to a particular process. An incomplete scan is reported as an error rather than a clean result.

The final scan starts after the direct child exits. Detached descendants are not automatically terminated; they can outlive the observation interval and continue modifying files.

Do not use this tool to execute untrusted commands safely or as proof that a command had no side effects. Do not rely on an allow entry as a filesystem permission: it affects reporting and exit status only.

## Reporting a problem

For an ordinary bug, use a synthetic reproduction in the repository's issue tracker when available. Include the Node version, OS, command structure with sensitive arguments replaced, and expected versus actual results.

No private security-reporting channel is configured in this source distribution. If your report is sensitive, share only a non-sensitive description requesting a private contact; withhold credentials, personal data, and sensitive reproduction details until a private channel is established. Do not upload real watched directories, raw child logs, or secrets to a public issue.

There is no promised response time or extended support policy. Review fixes and release notes before adopting an updated version.
