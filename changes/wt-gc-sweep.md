### Added

- `lot start` and `lot close` sweep the store's settled lots: each lot merged on the host has its worktree and review throwaways closed, on the proof `lot close` asks; a lot landed less than 10 minutes ago is left to its own `lot close`. One line says what was closed and why the rest was kept; a lot whose records cannot be read, or whose repository is gone, is named and left. A dry run and a simulated start sweep nothing.
- `lot start` refuses a new lot (exit 2) when the workspace's disk is under the free-space floor, naming the free space, the folder and `dialecte worktree prune`; a dry run says it too.
- `lot start` and `lot close` count the worktrees made outside the engine in one line; none is removed.
- A settled lot's worktree the sweep keeps for its uncommitted files alone has its `node_modules` moved to the trash, said in one line (`swept.reclaimed` under `lot start --json`); one kept for any other reason too (newer commits, another branch, an ignored file, a lock, a process) keeps it.
- `lot start --json` gains the keys `swept` (what the sweep did), `sweepSkipped` (why it did not run), `diskUnread` (the free disk could not be read) and `outside` (the worktrees made outside the engine). `lot close --json` keeps its array; the lines go to standard error.
