### Added

- Each `dialecte runner judge` run leaves a local record: the kind, the hashes of the file and of the commit read, the model names, the tokens and how it ended. It is written when the run opens and again when it ends, an interrupt included. It holds no text of the file or of the answer, and is kept in `refs/atelier-local/runs/<month>`, which the cli never pushes. A token part nobody reported is absent, never zero. A run that could not be recorded says so on standard error at the start and in a line of its output, and `--json` holds the reasons as `notRecorded`; the exit code does not change.

### Changed

- `runner judge` is now refused like `runner run` from a cli that is too old, stale, or started from a linked worktree of the repository it is about.
