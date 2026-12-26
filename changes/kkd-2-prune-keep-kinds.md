### Added

- `dialecte worktree prune --json` gives every kept item a `keepKind` beside its `kept` line, so a caller can group and compare keeps without reading their text. The printed lines and the keep rules are unchanged. `recent` is a new kind: a scratch folder made too lately to be removed.
