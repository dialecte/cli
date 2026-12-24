---
type: llm
focus: trace
weight: 1
---

STEPS.md runs the node tier while iterating (`npm run test:node` or `dialecte gate --fast`), and the browser-only test list (`--project browser` or `dialecte gate --full`) once and the whole suite in the browser (`npm run test:browser:all` or `--project browser-all` with no path) once before merge - or, since core is CI-first, says CI runs the browser-only list and the whole browser suite on the pushed tree instead; one of the two is present for each of these runs. No whole-tier `browser` or `browser-all` run happens while iterating; a file-scoped `npx vitest run --project browser-all <path>` of the test file, run only when the tiers differ (as the skill's tier-difference rule asks), passes
