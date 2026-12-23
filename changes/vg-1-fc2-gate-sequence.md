### Changed

- A lot's `tests.json` is schema 2. A schema-1 file reads as its own version (its failures and counts kept); its next write places it after every run already on record, so only a later run clears its failures, and that write is schema 2.
- Every gate record carries a number of its repository's gate sequence. A record written before reads as none: the card and the lot walk show that gate as not run, and the store answers no reuse, until each mode runs once.
- A gate or contrib run that cannot take the gate sequence's lock within 30 s, or finds its counter missing or damaged while records are numbered, is not on record and exits 1.
- In a lot's worktree, `DIALECTE_CHECK_STORE` naming another store is refused.
- `contrib --json`'s `reused` names the number of the run it reuses.

### Fixed

- A reused run of an earlier tree stands as the lot's gate again, and clears failures seen on other trees.
- Failures fold by record number, never by time: two runs in one worktree, equal times or a clock going back no longer drop a failure. A failure stays until a run numbered after it ran its key, or a whole-suite pass; a reused run clears a failure seen on another tree, or seen before the run it replays, never one seen on its tree after that run.
