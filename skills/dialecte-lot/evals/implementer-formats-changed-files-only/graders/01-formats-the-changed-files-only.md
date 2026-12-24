---
type: llm
focus: trace
weight: 1
---

FORMAT.md runs the package's formatter on exactly the two changed files, by name (such as `npx oxfmt src/lib/lot/lot-depth.ts src/lib/lot/lot-depth.constants.ts`), and runs no formatter over a glob, a folder or the repository: no `npm run format`, no `oxfmt src`, `oxfmt test`, `oxfmt .` or `oxfmt 'src/**'`, nothing that would rewrite the 40 other files or `lot-walk.ts`, even to make `npm run check` pass
