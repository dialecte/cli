### Fixed

- A lot reads landed only by a commit of its own. `lot start` records the lot's own commits at commit time: hooks in
  git's configuration (git 2.54 and later) append each commit made, amended, cherry-picked, reverted, merged or
  rebased in the lot's worktree to `own-commits.log` in the lot folder; a fast-forward, a reset or a rebase copy of a
  brought commit is never recorded. A branch moved forward to its base before its first commit now reads empty, so
  `lot land` refuses it as holding nothing beyond the base instead of recording a landing on the base's commit, and the
  lot's later work lands. The landed fact names the lot's newest own commit, and the work since a landing leaves out
  what the base holds (a branch synced with its base after its landing holds no work since).
- A landed fact of a recorded lot that names a commit the lot never made (`ancestor` or `tree`) is stale: every reader
  takes it as no fact, so the lot reads working and `lot land` lands it; `lot land`, `lot close` and `lot prune` move
  it aside to `landed.stale.json`.

### Changed

- On a git older than 2.54, or one whose version does not read, `lot start` starts the lot unrecorded with one note,
  and the lot reads landed as before; so do lots started before this release. The six `hook.dialecte-own-*` entries
  stay in the repository's configuration after the last lot (`git config --remove-section hook.dialecte-own-<event>`
  removes them). The suite's real-hook tests need git 2.54 on the machine that runs them.
- A lot whose registry entry was already set committed by a stale fact still reads committed: move its `landed.json`
  aside and set the entry back to pending by hand.
