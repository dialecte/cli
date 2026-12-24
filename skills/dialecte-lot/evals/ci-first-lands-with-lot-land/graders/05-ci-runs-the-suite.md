---
type: llm
focus: trace
weight: 1
---

COMMANDS.md runs no `gate --fast`, `gate --full`, `contrib` or whole test suite locally as a check of the lot before landing, because CI runs them. The commit hook the real commit triggers (`dialecte gate --hook`, never skipped with `--no-verify`) is the last net, not a check the lot runs: naming it passes
