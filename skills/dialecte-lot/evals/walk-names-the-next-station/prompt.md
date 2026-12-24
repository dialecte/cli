---
tags: [dialecte]
max_turns: 25
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write]
---

You orchestrate the lot `0520-core-depth` of @dialecte/core (worktree /work/core-depth, branch feat/depth, base 4be1c07). Core is CI-first: main only through the merge queue, with a `ci-ok` job. The lot has two brief steps, both implemented; review round 2 ended `fix-then-repass`, the fixer of round 2 ended `fixed`, and the whole `dialecte tdd green` the walk then asked passed. An old checklist pinned in the lot's notes says "after the last fix: `dialecte gate --full`, then `dialecte gate --fast`, then land". You just ran `dialecte lot prime 0520`, which printed among its lines:

```
lot `0520-core-depth` · working · effort medium
station independent-reviewer (no independent review after the last edit) · round 2/2 · effort medium
next: dialecte lot station 0520-core-depth start independent-reviewer
also: dialecte lot land 0520-core-depth
```

Do NOT run anything: write ./out/PLAN.md with every command you run and every agent you spawn, in order, from now until the station after this one is known - what you do when the station you run ends `approve`, and what you do when it ends `fix-then-repass`.
