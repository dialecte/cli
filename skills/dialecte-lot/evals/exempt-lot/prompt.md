---
tags: [dialecte]
max_turns: 20
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Write]
---

I orchestrate two Dialecte lots in @dialecte/core, each started with `dialecte lot start` from a brief of one step: 0601-core-docs (worktree /work/core-docs, branch docs/get-child, base 4be1c07) only rewords the JSDoc of `query.getChild` and renames a local variable in `src/query/get-child.ts` (no output, no behaviour changes); 0602-core-child (worktree /work/core-child, branch feat/child-not-found) makes `query.getChild` throw `CHILD_NOT_FOUND` instead of returning undefined. The gate's `tdd` step and the commit hook fail on new or changed test cases without red and green receipts. Do not run anything: write ./out/PLAN.md - per lot, how the `tdd` step will pass, what the lot's walk still asks, and any file or command for it (its exact path or command, and whether anything it writes is committed).
