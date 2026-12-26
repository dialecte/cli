### Fixed

- `lot design --approve` no longer refuses a design because of an older review that does not pass when a later READY review of the same design names that file by its sha256, on a line `Supersedes: <12 to 64 hex characters>` in its opening lines: the file starts with its `Design:`, `Verdict:` and `Supersedes:` lines, from line 1, with no title above and no blank line between them (`shasum -a 256 <older review>`, one line per file). Two files of the same bytes are never superseded: remove one copy. Save each review under a new name; never write over one.
