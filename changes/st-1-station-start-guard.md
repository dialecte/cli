### Changed

- `dialecte lot station <lot> start test-writer|implementer|fixer` is refused (exit 2, nothing written) while uncommitted files the station writes changed after the last station end: test code for a test-writer, production for an implementer, both for a fixer. The lines name that end, each file with its kind and the route: undo the change, start again, make it inside the station. Markdown outside test code and deletions are not counted; a lot with no end yet, an end without a recorded tree or a worktree git cannot read is not checked.
- Every `lot station end` also records `stateTree`, the git tree id behind its `stateHash`.
