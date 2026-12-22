### Changed

- A lot's commits through the hook are judged by the brief's commit list (`lots`): a whole commit passes, a partial commit that leaves out exactly the later entries passes as that entry (its tdd step skipped, its install read at the working tree), and any other partial commit is refused by a `commit-set` step naming the paths it leaves out (and the entry a split cuts in two). A new brief whose entries share a path is refused (`lots-overlap`).
- `gate --commit-msg <file>`, run by the new `.husky/commit-msg`, refuses a declared commit whose title is not its entry's message.
