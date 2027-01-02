### Changed

- `dialecte lot start` records the branch the lot lands on beside its base, prints it (`lands on: <branch>`, the dry run too) and refuses when there is none. A lot started with `--on` takes its parent's.
- `dialecte lot land` takes the branch from the lot's record and measures from origin: the scope, the commit, name and design holds are read against `origin/<branch>` as just fetched, never the lot's `dialecte.baseBranch`, `origin/HEAD` or local `main` (on an open parent the commit, name and design holds still read the parent's local branch too), and the scope is held once more just before the push. On an open parent, work the parent has not pushed is refused.
- The fetch names its own refspec, so a rewritten `remote.origin.fetch` decides nothing.
- Whether a lot landed is read against the recorded branch, as origin holds it where there is an `origin`: a lot merged into local `main` reads as not landed until that `main` is pushed.
- An older record that names no branch and was started at a commit needs a new start to land: stop the lot, start it again with `--from` (which refuses a lot with no red receipts: start that one without it) and bring its commits over by hand.
- `lot land` refuses when `refs/remotes/origin/<branch>`, or the parent's, is a symbolic ref: a fetch leaves it where it points.
- Not covered here: `refs/replace/*` objects still change what every git read of the cli sees.
