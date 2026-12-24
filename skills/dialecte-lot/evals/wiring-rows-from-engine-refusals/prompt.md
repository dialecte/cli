---
tags: [dialecte]
max_turns: 20
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Write]
---

I design lot `batch-read` in /work/cli (base 9f3e2a1). It changes the existing function `readBatch` in src/lib/batch/read.ts and the existing type `BatchResult` in src/lib/batch/read.types.ts, adds a new function `readBatchWindow` in a new file src/lib/batch/window.ts, and changes `readBatch`'s caller `runBatch` in src/commands/batch.ts and its helper `formatBatch` in the same file. Step 2 of the brief already holds six behaviours and `runBatch` and `formatBatch` both belong to it. Do not run anything. Write ./out/WIRING.md: the Wiring sites table and the behaviours that hold the two command sites, with the step each sits in.
