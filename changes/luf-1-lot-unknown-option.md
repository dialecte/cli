### Fixed

- Every `dialecte lot` verb now refuses an option it does not know before it does anything (exit 2, nothing written or
  pushed): `lot land <id> --dry-run` landed the lot, as `lot land` has no dry run. An option is also no longer taken as
  another option's value (`lot stop <id> --reason --dry-run`) or, with one dash, as a text.
