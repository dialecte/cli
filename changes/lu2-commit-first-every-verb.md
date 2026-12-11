### Changed

- **Breaking:** `dialecte lot describe` (`--print` too) and `dialecte lot approve` refuse a worktree that holds a change not committed first, through the same check `lot land` uses: they name the paths and the way out, and send, record and approve nothing. `lot review` gives that one reason for the approval. `lot status` names the commit command when the tree holds only untracked files, or a new commit and an uncommitted file. `lot land` on a worktree git cannot read refuses with its own line instead of failing with an error.
