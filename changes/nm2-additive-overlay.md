### Changed

- `dialecte tdd red` judges a case on the base beside a `*.constants.ts` or `*.types.ts` file the lot modifies by additions only: the file is laid over the base like one the lot adds, named in the receipt's `overlaidAdditive` and on the case's line, so a test reading a new export is judged on its assertion and not on a missing export.
- A modification that changes or removes anything stays as the base has it. A case that would be a red and reads from such a file a name the base lacks is refused naming the read.
