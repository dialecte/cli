### Changed

- **Breaking:** the base-aware rules of `dialecte rules` (duplicate-read, shared-export-changed, docs-not-updated) no longer skip silently. Outside a lot they judge the change against the gate's base in a gate step or commit hook. Otherwise they judge it against the merge-base with the upstream base branch (origin's copy of origin's default branch, main or master), also on the base branch itself, where the change is the uncommitted work and any commit not pushed yet. When no base can be found, or a lot has no lot base it can read (its why naming a release tag found in its place: never the quality base), `rules` exits 2 with why and the fix, so the gate's rules step fails instead of passing with the rules unrun.
- The line `quality: since <short> (gate)` names a base handed by the gate that is not the upstream merge-base (a hand-over or rehearsal base, `gate --base`).
- `dialecte contrib`'s rules row notes that it does not run the base-aware rules.

### Added

- `dialecte rules --no-base` skips the base-aware rules and prints `quality: not run (--no-base)`; with `--base` it exits 2. A run with no commit yet, or outside a git repository, prints `quality: not run (no commit yet)` or `quality: not run (not a git repository)`.
