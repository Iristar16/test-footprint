# Scope research

Research date: 2026-10-31. These notes explain the chosen scope; they are not evidence of market size, originality, or likely adoption. Linked issue descriptions are user reports, not independently reproduced incidents.

## Observed problem

Passing tests do not necessarily leave real application data untouched.

- [anthropics/claude-code #60835](https://github.com/anthropics/claude-code/issues/60835) reports generated tests writing backup fixtures to a mounted production NAS. One environment variable had been isolated while another default path still pointed at shared storage. The tests passed. This motivates observing an explicitly selected state directory in addition to checking test exit status.
- [garrytan/gstack #3162](https://github.com/garrytan/gstack/issues/3162), opened October 12, 2026 and closed when reviewed, describes CLI tests leaving new directories under the developer's real `~/.gstack/projects`. The reproduction passed 32 tests. The report distinguishes unrelated changes from a concurrent Claude session and describes using a private home for reproduction. This motivates honest attribution limits and contained demos.

These incidents support a concrete workflow problem. Two reports do not establish how common it is, and closure of an issue should not be described as an unfixed product defect.

## Alternatives considered

| Direction | Evidence or existing implementation | Decision |
| --- | --- | --- |
| Explicit test-side-effect observation | The two reports above; [Agent Footprint](https://github.com/Amossse/agent-footprint) already wraps commands with deterministic filesystem snapshots and Markdown/JSON reports. | Selected for small implementation scope and a clear local demonstration. Existing overlap is substantial; no originality claim. |
| Agent instruction scope audit | [Codex #38065](https://github.com/openai/codex/issues/38065) reports missing per-repository instructions in multi-root workspaces; [ctxlint](https://github.com/tqakdev/ctxlint) already documents per-tool, per-directory loading profiles and reference checks. | Useful problem, but a small generic auditor would duplicate an existing tool and need to track changing loader semantics. |
| HAR failure evidence for agents | [Google's HAR sanitizer](https://github.com/google/har-sanitizer) documents sensitive data in captures; [Bugtape](https://bugtape.ai/tools/har-sanitizer/) already offers local sanitization and an agent summary; [HarborDiff](https://github.com/Wildchiken/harbor-diff) already offers local capture comparison and shareable reports. | Useful, but the proposed basic feature set has direct alternatives and requires careful redaction boundaries. |
| Worktree server identity | [VS Code #313472](https://github.com/microsoft/vscode/issues/313472) describes port collisions and tests targeting the wrong server; [Portless](https://github.com/vercel-labs/portless) offers named local URLs with worktree support. | Ordinary port management is already covered. A proxy label alone cannot prove which application code served a response. |

## Positioning and nearby tools

Test Footprint is a small Node.js tool for observing explicitly chosen directories around a test command. It adds no model call, daemon, hidden scan, or automatic rollback. It can produce a report and a CI-friendly exit status, while leaving expected changes visible through an allow list.

This is a useful packaging and workflow choice, not proof of a unique technical invention. [Agent Footprint](https://github.com/Amossse/agent-footprint) is a direct alternative. [pyfakefs](https://github.com/pytest-dev/pyfakefs) approaches Python tests by substituting an in-memory filesystem. [pytest's temporary directory fixtures](https://github.com/pytest-dev/pytest/blob/main/doc/en/how-to/tmp_path.rst) help tests put data in a contained location. Choosing isolation or prevention may be more appropriate than observation for a particular project.

The intended first use is narrow: select an application's state directory, run an already-trusted test command, and inspect unexpected persistent changes. The report cannot identify the writer or certify that unobserved paths were unchanged. Concurrent processes, non-atomic scans, and reverted transient writes limit the evidence.

No star-growth, popularity, usage, or performance claims were verified or used to justify this project.
