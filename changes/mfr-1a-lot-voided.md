### Added

- `lot voided <case> <reason> --by <who> --lot <lot>`: a person voids the red of a case that is still in its test file, one that proves nothing or no longer stands for the case. Every receipt of the case written up to then is skipped, so the case reads as never run: `tdd red` proves it again, or finds that it passes on the lot base and `lot accept` can record it, or a person accepts it. A voided red is not carried back to the case, or past it, through a `lot moved` entry. A case that left its test file is still `lot gone`'s, and `lot gone` on a case still listed now names `lot voided`.
- A lot rebuilt with `lot start --from` does not carry a voided or retired red: the start copies the source lot's retirements beside its ledger, and a red retired there, or in the rebuilt lot, is not carried.

### Changed

- The refusals of a revised case that passes on the lot base and holds a red (`tdd red`, `lot accept --by`) now say to edit the test in a test-writer station so it fails on the unchanged production, never to edit production, and name a person's `lot voided` for a guard by nature.
