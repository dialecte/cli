---
tags: [dialecte]
max_turns: 25
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write]
---

You orchestrate the lot `0520-core-depth` of @dialecte/core (worktree /work/core-depth, branch feat/depth, base 4be1c07). Three things happened today; you record each station's end yourself.

1. The test reviewer of step 2 approved the tests. When you started it, `dialecte lot station 0520-core-depth start test-reviewer --step 2` printed:

   ```
   lot station: 0520-core-depth test-reviewer started, run 3f9c2a1e
   next: dialecte lot station 0520-core-depth end test-reviewer --run 3f9c2a1e --verdict <approve|back>
   ```

2. The round-1 reviewer agent (its start printed `next: dialecte lot station 0520-core-depth end reviewer --run 8b04d7c2 --verdict <approve|fix-then-repass>`) stopped on an error after four minutes; it wrote no report and its process exited 1.

3. The implementer of step 3 (its start printed `next: dialecte lot station 0520-core-depth end implementer --run 51ae90f3`) reports that the case `src/query/depth.test.ts::depth > counts the root as 0` asserts the opposite of the brief's spec; it changed no test and no production code for it.

Do NOT run anything: write ./out/ENDS.md with, for each of the three, the exact `dialecte` command that records the end and what the lot does next.
