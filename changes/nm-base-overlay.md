### Changed

- `tdd red`'s base run now lays the constants and types files (`*.constants.ts`, `*.types.ts`) a lot adds over the base copy, as it does the test code. A test importing one is judged on its assertion (red on base, or refused as passing there) instead of failing on a missing module. The receipt lists them in `overlaid` and the case's line names them; a modified or renamed file keeps the base's own bytes.
- A moved or carried case importing a constants file the lot adds, and passing on the base, is now refused `MOVED_PASSES_ON_BASE` or `CARRIED_PASSES_ON_BASE` instead of carrying its earlier red.
