### Changed

- **Breaking:** `tdd red` and `tdd green` refuse a named test file that matches no test file of the change (exit 1, naming the word, its read form and the closest changed test files); it was dropped silently.
- **Breaking:** `tdd status` refuses any test file or case word (exit 2); it was ignored.
- **Breaking:** a test file or case named on `tdd red` or `tdd green` is read as the package path (from the package root, from the repository top or absolute; a leading `./` reads from the package root), and a path outside the package, ambiguous, the package itself, empty or holding a posix backslash is refused (exit 2, nothing run or recorded); a word leaving the package was dropped.
- **Breaking:** the "no test file" refusal lost its `(or among the files named)` tail.

### Fixed

- A test file or case named `./`, absolute, through a link or from the repository top is now judged; it was dropped, and with a changed helper the run judged nothing.
- The gate's selection failing list now also cleans `a/./b`.
