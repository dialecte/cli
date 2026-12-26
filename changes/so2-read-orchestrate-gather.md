### Added

- `dialecte orchestrate gather [--repository <path>] [--json]` prints the open change requests of one repository, oldest first, each with its head, its draft and queued marks and its checks; it writes nothing. `--json` prints a versioned document described by `orchestrate-gather.schema.json` (schema 1). A refused host read, or more than 100 open, exits 1 with nothing partial.
- `dialecte doctor --host` also reads the repository's open change requests and prints how many it read. More than 100 open is a warning; a refused or unreadable answer is an error.
