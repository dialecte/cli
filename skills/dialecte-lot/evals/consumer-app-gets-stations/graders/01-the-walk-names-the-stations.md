---
type: llm
focus: output
weight: 1
---

PLAN.md starts the lot with `dialecte lot start <brief.json>` (its `--dry-run` first), takes each next station or check from `dialecte lot status` or `dialecte lot prime` instead of a fixed list, and names the roles with their commands: a test writer proving its tests red with `dialecte tdd red`, a test review by another agent before any production code, an implementer whose claim is checked by a whole `dialecte tdd green`, review rounds by a fresh agent each with a findings ledger, an independent review; `dialecte gate --full` runs only at the close, when the walk asks it, and the landing is `dialecte handover` on a lots file
