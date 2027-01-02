### Changed

- In a store lot's own worktree, `tdd red` is refused (exit 2, nothing run or recorded) when production of any package changed after the last edit station ended and no edit station is open: edited, added, deleted, put back or committed since. It names each file and how to undo the change. At another lot base, or when the comparison cannot be read, the red is taken and one `!` line says it was not checked; the end of the next edit station that changes a file closes that.
- A station start and a station end record the lot base of their worktree (`lotBase`); a base that cannot be read is left out and refuses neither.
