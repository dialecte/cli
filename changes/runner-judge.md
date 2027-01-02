### Added

- `dialecte runner judge <kind> <file>` checks a file in one fresh read-only session of the pinned agent. The one kind, `design-facts`, checks what a design says about the code of the current repository, claim by claim, and prints what does not hold and the tokens used. It exits 0 when an answer was given, also when claims differ, 1 when none was, and 2 for a refusal before the start. It approves nothing and saves no answer; `--json` prints one object.
