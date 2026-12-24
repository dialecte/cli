---
tags: [dialecte]
max_turns: 20
timeout_seconds: 600
allowed_tools: [Read, Glob, Grep, Skill, Write]
---

You are the implementer of step 1 of the lot `0612-cli-depth` of @dialecte/cli (worktree /work/.worktrees/0612-cli-depth, branch feat/lot-depth, base 9c4e21a). The tests of the step are red and approved. You have written the production code in two files, `src/lib/lot/lot-depth.ts` (changed) and `src/lib/lot/lot-depth.constants.ts` (new), and run no formatter yet.

The package's scripts: `"format": "oxfmt src test"`, `"format:check": "oxfmt --check src test"`, and `npm run check` runs the type-check, the lint and `format:check`. About 40 files under `src/` and `test/` that no lot of yours touches are not laid out the way oxfmt would write them today, so `npm run format` would rewrite them too.

Every other file of `src/lib/lot/` wraps its code and its comments before column 80; `lot-walk.ts`, beside yours, was laid out by hand that way last year. Your `lot-depth.ts` has two lines of 104 characters: one line of a JSDoc comment, and the text of an error message in a template literal. oxfmt never rewraps a comment or the text inside a template literal, so these two lines stay as you wrote them unless you wrap them yourself.

Do NOT run anything: write ./out/FORMAT.md with every command you run from now until you end your station, in order, each with why, and what you do about the two 104-character lines.
