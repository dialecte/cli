### Added

- A run lock per lot: a second `tdd red|green`, gate mode, `lot snapshot`, `lot land`, agent `lot accept` or case-form `lot moved` on a lot is refused at its start, naming the process that holds it, instead of racing it. A person's `--by` line and `lot status` never wait for a run.

### Changed

- Breaking: a `gate` or `contrib` step that writes a file git does not ignore now fails the run (exit 1, the tree moved during the run). Before, the run passed and stored no record.
- `tdd red|green`, plain `gate` and `contrib` record nothing for a tree that moved while they ran, and exit 1 saying so (`tdd red|green` also refuse the same way when the tree cannot be read to tell). For a run whose linked dependency changed while it ran, the line `gate` prints now reads `not stored for reuse: a linked dependency changed while the steps ran`, and `contrib` never prints it. `lot accept`, `lot moved` and `lot gone <case> --by` refuse when the file of the judged case changed during their listing; an accept line records the file as it was before the listing.
