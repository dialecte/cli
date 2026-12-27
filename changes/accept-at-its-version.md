### Fixed

- An accept counts only at the version of the case it names. An accepted case edited since is refused by `tdd red` at every run (it no longer accepts itself on the second one), and `tdd green`, the gate and the commit hook refuse it by name. The note names a route that works: `lot accept` when the case passes on the lot base, else a person's.

### Added

- `dialecte tdd log [<run>] [--json]`: each `tdd red` and `tdd green` of a lot is kept in the lot folder with its steps and whole output, and read back by number.
