### Fixed

- A reference pattern or a lot base’s `package.json` that cannot be read is named, by its setting and position or by its commit, in every line that reports it.
- A `[...]` set in pytest’s `python_files`, `testpaths` or `norecursedirs` is read as Python reads it, so a backward range no longer stops `tdd`.
- A hand-over’s `merges.json` or `lots.json` that is not JSON is named by its path, without its text; `lots.json` keeps the position of the fault.
