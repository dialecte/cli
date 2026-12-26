### Fixed

- `lot design --approve` no longer refuses a design because of an older review that does not pass when a later READY review of the same design names that file by its sha256, on a line `Supersedes: <12 to 64 hex characters>` that starts at the margin (`shasum -a 256 <older review>`, one line per file). Save each review under a new name; never write over one.
