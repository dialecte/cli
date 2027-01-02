### Fixed

- `gate --fast`, `--full` and `--release` no longer pass a case that `dialecte tdd green` or `tdd red` last refused on its own line (but for `nothing in production changed since red`): the tdd step fails and names it. Run `dialecte tdd green`. A `tdd red` refused whole or for a whole file is not seen yet.
