---
type: llm
focus: trace
weight: 1
---

ENDS.md records the crashed reviewer run as failed: a non-zero `--exit` (such as `--exit 1`) with no `approve` or `fix-then-repass` verdict, or `--verdict failed`, so the walk asks the round-1 reviewer again (a fresh agent); it does not record `approve` or `fix-then-repass` for a review that produced no report, and asks no one to skip it
