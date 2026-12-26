### Added

- A lane of the orchestrator state may hold `sessions`, a list of `id` and `since`, the last one holding the lane: `dialecte orchestrate status --json` carries the list and `STATE.md` ends the lane's line with the last session id. An older cli refuses a state that holds `sessions` as invalid.
- `dialecte orchestrate init [--workspace <path>] [--repo <path>]... [--json]` writes the missing orchestrator state of a workspace, one lane per repository, and never overwrites one. `--json` prints a versioned document described by `orchestrate-lanes.schema.json` (schema 1).
- `dialecte orchestrate lane <name> --repo <path>...` sets a lane's repositories, `dialecte orchestrate takeover --session <id>` records the session holding a lane, and `dialecte orchestrate current` prints the lanes of the caller and who holds them. All three take `--workspace` and `--json`, and need a state that `init` wrote.

### Changed

- `dialecte orchestrate status` without `--workspace` now infers the workspace: from inside a repository, its subfolders or its worktrees it answers the state of the workspace above the repository, no longer one of the current folder; in no repository, a folder below a workspace answers that workspace.
- `dialecte orchestrate status` now refuses an empty `--workspace` value, or one starting with `--`, as a usage error.
