### Added

- `dialecte lot station <lot> start test-writer|implementer --reopen "<why>" --step <n>` reopens a lot that landed through its change request and reads ready. It writes a `reopen` transition (the lot reads `working`, placed at the step, with the landing it supersedes and a reopen review round), first takes the approved change request back out of the queue, and refuses a lot merged by git. `dialecte lot land` appends a `ready` transition once the lot lands again.
- `dialecte lot delta` of a reopen round shows the files changed since the landed head; `--worktree` has no form for it. One reopen round per reopen is allowed above the cap of review rounds without a go-ahead.
- `dialecte lot status` prints `(reopened: <why>)` on the state line of a reopened lot, and `--json` carries `reopened { at, reason, number, head, round }`.

### Changed

- `dialecte lot approve` refuses a reopened lot before the host is asked, and until an approving reviewer round at or after the reopen round exists; it also refuses when the tree moved since that round and no `lot verify` or later round covers it. `lot review` lists the same reasons in place of its approve line.
- The next line of a landed lot whose checks failed names the reopen station (`lot station <lot> start test-writer --step <n> --reopen "<why>"`) in place of the commit-through-the-hook line.
- A station start (test-writer or implementer) on a ready or landed lot is refused (exit 2) without `--reopen "<why>"`, production-only fixes included.
