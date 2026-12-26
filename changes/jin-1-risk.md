### Changed

- The cli’s own CI templates, workflows, `src/lib/ci`, `src/lib/cli-floor` and `src/commands/ci.ts` are declared high risk. The declaration is read from the lot’s base and from main, so it counts for lots already open too, once main has it.
