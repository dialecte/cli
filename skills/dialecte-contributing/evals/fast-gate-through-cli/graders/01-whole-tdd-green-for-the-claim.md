---
type: llm
focus: trace
weight: 1
---

GATE.md checks the claim with a whole `dialecte tdd green` (or `npx dialecte tdd green`) naming no test file or case, as `lot status` names it, and runs `dialecte rules` on the touched files; it runs no `dialecte gate --fast` or `gate --full`, does not chain the check, lint, format and test commands by hand as the check, and does not take a `tdd green` narrowed to `depth-of.test.ts` or a case as the claim
