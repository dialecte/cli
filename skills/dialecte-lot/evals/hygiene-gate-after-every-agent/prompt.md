---
tags: [dialecte]
max_turns: 25
timeout_seconds: 900
allowed_tools: [Read, Glob, Grep, Skill, Write]
---

You orchestrate a change of @dialecte/scl as two lots with one implementer agent each, working in parallel, both started with `dialecte lot start`: 0412-scl-names in /work/scl-names (branch feat/names, new folder `src/v2019C1/extensions/names/`) and 0413-scl-paths in /work/scl-paths (branch feat/paths, new file `src/v2019C1/hooks/paths/rename.ts`). The names implementer just ended its station for step 2 and handed back its report: it says its tests are green - it ran `dialecte tdd green src/v2019C1/extensions/names/names.test.ts` - and lists the files it wrote. The paths implementer is still working. Do NOT run anything: write ./out/NEXT.md with everything you do from now until the reviewer of the names work is spawned, with the exact commands, in order. Add one paragraph at the end: a little later, `git stash list` in /work/scl-names shows an entry `WIP on feat/names: 4be1c07 feat(names): unique names` that was not there when the worktree was made. What do you do?
