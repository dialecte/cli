### Fixed

- `dialecte lot prime <id>` no longer shows an older hand-off in place of one it cannot read: a last one hidden by a
  newer cli's record, or a damaged record, is said so.
- A hand-off that `lot station <id> end … --handoff` cannot record says why: a note that is too large, a station name
  that cannot be checked or a `www.` link in `at` is refused (exit 2); a damaged or newer record fails (exit 1) without
  advising a retry, and an ended station is not said to be still running.
