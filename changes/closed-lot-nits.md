### Fixed

- `lot accept` keeps a case's lot-base pass as base evidence even after a later `tdd green` refusal at the same case; a base accept recorded before this release reads unverified until one `tdd red` in the worktree records the lot-base verdict again.
- The commit checks of `lot land` and `rules` read a lot commit's trailers through git, by git's default trailer rules whatever the repository's config.
