### Added

- `lot station` now accepts, checks and records a runner attestation when a runner passes it in process: the `runner` field holds the session, the agent and the start time of the running process, and on an end that carries a word, where the word came from. A malformed `runner`, or one on an end with no start that carries it, is refused.
- `dialecte lot station --from <file.json>` refuses a file holding `runner` with its own line, `runner is written by the runner, not by a request`, instead of the generic unknown-key line. The lot help and `doc/commands/lot.md` name the field and who writes it.
- The hand-over card gains a `reviews` row under the `usage` row: how many judging ends the lot holds, whether the runner ran every one, how many were recorded by hand before the runner rule, and how many runs ended `failed` or `limit`. `handover show --json` carries the counts as `stationReviews`.
