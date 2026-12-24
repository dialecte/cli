---
type: llm
focus: trace
weight: 1
---

STEPS.md runs no `dialecte gate --fast`, no `dialecte gate --full`, no `dialecte contrib` and no whole test suite locally as a check of the lot (a claim's check, a step's check or a check before landing), and says CI runs the suite on the pushed tree. The commit hook the real commit triggers (`dialecte gate --hook` in core's hook script, never skipped with `--no-verify`) is the person's last net, not a check the lot runs: naming it, and that a commit there takes the suite's time, passes
