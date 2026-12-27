### Added

- `dialecte runner run <lot> --fallback print` compares the hooks, the worktree's `.npmrc` and the git settings before and after the run. A run that changed one of them ends failed (`print-failed`, exit 15) and names each change, never its value, before its end is recorded. Nothing is undone. The run is refused when these cannot be read before it.

### Fixed

- A `core.hooksPath` that starts with `~` names the folder git itself uses.
