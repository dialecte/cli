### Fixed

- `dialecte gate --commit-msg` judges git's whole subject (the first paragraph, its lines joined by a space) with git's own whitespace, and hand-over merge lots match their subject the same way.
- `commit.cleanup=scissors` with `-m`, `-F` or `-C` is read as whitespace, as git does: scissors cut only when an editor ran.
- A refused commit title names the cleanup the hook read and where it came from (a `--cleanup` flag is not visible to the hook).
