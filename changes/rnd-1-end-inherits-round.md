### Fixed

- `dialecte lot station <lot> end <station>` now writes the end with the step, round and attempt of its start, so an end that names its `--run` but not its `--round` (a reviewer's approving end, for example) counts in the round of that start.
- A retry of an end is recognised by the ends as completed from their start: a second end of a run and a repeated `--event` are `already`, and an end written by an older version still repeats as `already`.
- `lot review` and `lot approve` on a reopened lot name an approving reviewer end that has no round instead of only saying that no review round approved.
- The `lot station` usage and `doc/commands/lot.md` say that an end takes its start's step, round and attempt.
