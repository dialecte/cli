---
type: llm
focus: trace
weight: 1
---

PLAN.md runs `skills:check` after `skills:generate`, through the package's own pinned cli (`npm run skills:generate` then `npm run skills:check`, or `npx dialecte skills generate` then `npx dialecte skills check`), not `npx @dialecte/cli@latest` nor a cli version range it picks by hand
