### Changed

- In the cli's own package, a gate step that runs the cli's source (`node src/cli.ts …`: rules, changelog check, ci check) now runs the cli running the gate, so a lot's gate is judged by the cli that runs it, not the lot's source; in any other package such a step runs as written. `skills check` still runs the package's own source, since its step is the npm script `skills:check`.
