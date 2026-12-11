### Changed

- The hand-over probe and `commit.sh` now run only the repository's own `node_modules/.bin/dialecte`, never `npx`, its cache or a parent folder.
- A repository whose cli is only in a parent folder, global or cached by `npx` now gets the `node <this cli> handover run <folder>` card, and its `commit.sh` stops with the install line.
- A monorepo whose cli is hoisted to the root is unchanged; one that installs the cli only inside a workspace package reads as having none.
- The cli's own repository has no bin of its own, so its card always gives the node line.
- A hand-over folder written before keeps its old `commit.sh` until `handover --rehash`.
