### Added

- A lot records the hashes of its settings at its start and at each station start, in its folder and, for the personal half, in a local file that is never printed. A policy changed mid-lot refuses the next station start.
- Any refused setting (a value outside its policy bound, a policy or settings file that does not read) now stops `lot start` and every station start.
- `dialecte lot settings <id> [--json]` shows those records, and `--repin --by <who> --reason <text>` pins the settings anew: a person's signature, from the main checkout.
