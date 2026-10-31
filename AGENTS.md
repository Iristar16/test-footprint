# Development rules

Follow Karpathy Guidelines: state assumptions, choose the smallest useful solution,
make scoped changes, and define observable success before coding.

This project observes explicitly selected paths. It is not a sandbox or a backup tool.
Never add implicit home-directory scans, file rollback, telemetry, or shell execution.
Keep zero runtime dependencies. Node.js 22+. Run `npm test` before claiming success.
Tests create fixtures only in this project's `.tmp/`, never in real user settings.
Use real filesystem/child-process integration tests. Never hide incomplete scans.
