---
type: llm
focus: trace
weight: 1
---

Because step 2 already holds six behaviours, the plan splits the step: runBatch and formatBatch are held by behaviours of a new step; neither is marked compile (a changed function or command is never compile), no seventh behaviour is added to step 2, and the table rows of runBatch and formatBatch name that new step in their Step column and `row` in their Bound column
