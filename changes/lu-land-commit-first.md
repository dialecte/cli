### Changed

- **Breaking:** `dialecte lot land` refuses a worktree that holds a change not committed (staged, unstaged or untracked; ignored files and the lot declaration are not counted) before any other check or write, naming the paths and the way out: commit them through the hook, or remove them, then land again. It no longer pushes the committed head past uncommitted files, and no later check reads a tree that is not HEAD.
