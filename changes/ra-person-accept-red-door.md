### Fixed

- `lot accept <case> <reason> --by <who> --lot <lot>` no longer writes a person's accept for a case that has a red receipt, which never counted: it refuses before writing anything (exit 2) and names the case's route. The case is already proven, its `tdd green` proves it, or, when its test was edited since its red, put the test file back as its red froze it or revise it in the test station and run `tdd red` (an edit that makes it fail when it passes on the lot base too). The `lot accept` help says a person's accept does not apply to a case with a red receipt.
