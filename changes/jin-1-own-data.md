### Changed

- In a linked worktree of the cli’s own repository, `ci check`, `ci sync` and `skills check` judge the change with the CI templates and the command and station lists that worktree holds; the judging code stays main’s. A template the renderer cannot render is refused.
