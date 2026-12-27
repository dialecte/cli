### Fixed

- `tdd red` and `tdd green` refuse while a merge or a rebase is in progress; after a merge-in or a rebase,
  `tdd green` also runs the test files that arrived with the base and refuses those the lot's change breaks.
