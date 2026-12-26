### Fixed

- `dialecte worktree prune` no longer removes a worktree holding an edit that `git status` hides. A file on disk flagged assume-unchanged or skip-worktree keeps the worktree, with the count and the first path, and so does a read of those paths that fails (`hidden paths not read: <why>`). A flagged path absent from disk, as in a sparse checkout, keeps nothing. `--yes` reads them again after the confirmation, once, before the first move.
