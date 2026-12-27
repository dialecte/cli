### Changed

- The cli's own `dialecte.gate.hook` list is now `check`, `guards`, then `rules` on the touched files: the new `guards` step runs the test files tagged `@guard` (`src/guard-tests.ts`), so a whole `dialecte tdd green` in a lot's worktree and the commit hook refuse on a red guard, each failed file named `guard red: <file>`, before CI does. A tree without that script passes the step.
