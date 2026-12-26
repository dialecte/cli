### Changed

- The summary line of a sweep of settled lots (`lot start`, `lot close`) now counts the kept items by the kind of their keep (`2 uncommitted only, 1 in use`) instead of by each full reason text, so it no longer grows with every kept item. Each full reason stays in `swept.kept[]`, and `lot prune` prints it.
- `lot start --json`: `swept.counts.texts` is replaced by `swept.counts.keeps`, the count of kept items per kind, and each item of `swept.kept[]` gains `keepKind`.
- `lot prune --json`, `lot close --json` and `lot close --feature --json` give `keepKind` beside each `kept`, so a caller reads why an item stayed without parsing its text. The kept texts are unchanged.
