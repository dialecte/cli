### Fixed

- `tdd red` and `tdd green` refuse while a merge, a squash merge or a rebase is in progress; `lot station start`
  and `record snapshot` now refuse during a squash merge too.
- After a merge-in or a rebase, `tdd green` also runs the test files that arrived with the base and refuses those the
  lot's change breaks. It does not yet notice a case that the lot's change keeps from running at all. A failing arrived case is run
  alone on the base, so one that needs an earlier case of its file can read as failing there too.
