### Fixed

- On a package that does not declare vitest (pytest, `node:test`), a red whose test file left the change fails the gate's `tdd` step and the commit hook, as it fails `tdd green`; the step was skipped.
- In a repository of several packages with a `package.json` a package below the top is no longer refused for another package's red, which that package's own gate refuses; receipts name their package from now on. The gate at the repository top judges every package's receipts where it did before. The limit: a red owed by one package is no longer refused by another package's gate, so run the gate in each package the change touches; `lot land` and `lot approve` do not ask for it.

### Changed

- Receipts written before name no package and are judged as before; in a repository of several packages the gate's step, and `tdd status` when it lists anything, name them and say how to prove them anew.
- A lot begun before this build, on a package without vitest, keeps the false green for the reds it had already recorded: the gate still skips them once their file is gone; `tdd green` and `tdd status` name them.
- An unreadable receipts file fails the step on a package without vitest too, nested ones included; the line names the file and says to move it aside.
- In a checkout that is no lot, where a red was merged and its file changed or left since, or a red was dropped, move the old receipts file (`dialecte-tdd.json` in the git folder) aside, else the step refuses that red.
- What carries and what does not: a package renamed or moved as a whole, its old folder gone, keeps its receipts. A test copied or moved into another package does not: it is refused there (`missing receipt`, `it ran green`, `no red receipt`) until it is proven there, and the refusal prints the steps. A moved test's red stays owed in the package it left, whose gate refuses it until a person retires it there (`lot gone`).
