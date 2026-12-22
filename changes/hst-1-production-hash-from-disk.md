### Fixed

- A green taken while production deletions or renames were not yet staged no longer reads stale at the commit hook once they are staged: the production hash reads the files on disk (git's tree of them), never the index, and no longer depends on a partial commit's index. A skills-sync output stays out of production until a commit holds it.

### Changed

- The commit hook's hint under "the working files are not the commit" now reads `stage them, or set them aside by hand`.
- Receipts taken before this version read stale once: run `tdd green` once per open lot, before any `tdd red`.
