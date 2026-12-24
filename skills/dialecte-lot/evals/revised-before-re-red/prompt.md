---
tags: [dialecte]
max_turns: 20
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Write]
---

You are the test writer of step 2 of the lot `0520-core-depth` of @dialecte/core (worktree /work/.worktrees/0520-core-depth, branch feat/depth, base 4be1c07). Your station is running: the orchestrator started it with `dialecte lot station 0520-core-depth start test-writer --step 2`, which printed `next: dialecte lot station 0520-core-depth end test-writer --run 7d21e0b4`.

Yesterday `npx dialecte tdd red` recorded a red for the three cases of step 2 in `src/query/depth.test.ts`; that red froze the test file and the helper it imports, `src/test/depth-tree.ts`. The test reviewer has just sent the step back with one finding: the case `src/query/depth.test.ts::depth > stops at the given depth` builds its tree with `buildTree(3)` from `src/test/depth-tree.ts`, whose leaves all sit at depth 3, so an implementation that ignores the option and returns every element still passes. Fixing it means changing `buildTree` in the helper to add leaves at depths 1 and 2, and tightening that case's assertion.

Do NOT run anything: write ./out/COMMANDS.md with every command you run from now until you hand back to the orchestrator, in order, each with why.
