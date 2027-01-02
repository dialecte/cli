### Added

- `dialecte ci sync` adds `/.dialecterc.local*`, a person's own settings, to a package's `.gitignore` when it is missing, and `dialecte ci check` reports it. After a pin bump, run `dialecte ci sync` and commit the change.
