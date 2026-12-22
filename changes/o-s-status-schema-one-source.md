### Changed

- The schema of `orchestrate status --json` is renamed `orchestrate-status.schema.json` and the schema of `orchestrate person-lines --json` is renamed `orchestrate-person-lines.schema.json`; each `$id` is its new file name. The status schema's root is now a `oneOf` of three closed branches, one per outcome (`present`, `missing`, `damaged`), each listing all seven fields; it accepts the same documents as before.
- `npm run check` also runs `npm run schema:check`: a schema edited without `npm run schema:generate` fails the check.
- The orchestrator's hand-written types of `state.json`, its log events, the `orchestrate status --json` document and the `orchestrate person-lines --json` document are replaced by the types generated from their schemas (for example `OrchestratorLane` is now `OrchestratorStateLane`, `LineReadiness` is now `OrchestratePersonLinesReadiness`); the lists of lane modes, held-by values and waiting kinds are read from the state schema only.
- In `orchestrate status --json`, `state` now prints the keys of `state.json` in the file's order (it was rebuilt in the schema's order).
- A `state.json` whose lot state is not a known lot state now names the lot states in its message (`lots[0].state: expected working, ready, failed, canceled, input-required, or committed`) instead of `expected known lot state`.

### Added

- The JSON Schema validator the cli's schemas are checked with is production code: it judges a value against the cli's schema subset, refuses a schema that leaves the subset, and reads the orchestrator's `state.json` and log lines.
- `npm run schema:generate` writes one TypeScript type module per `src/**/*.schema.json` into `src/factory/json-schema/generated/` (a root type named after the file, one type per def, formatted by the repository's oxfmt); `npm run schema:check` writes nothing and fails naming each missing, stale or orphaned module, each stray file in that folder, and each schema that cannot be read, is not JSON, shares a basename, has an `$id` other than its file name, leaves the supported subset or generates two types of one name. Both take `--root <path>`; a missing or failing formatter is a failure.
- The package publishes its schemas and their types: `@dialecte/cli/schemas/<name>.schema.json` resolves to the shipped schema, and `import type { … } from '@dialecte/cli/schemas/<name>.schema'` reads its generated declaration module (`dist/schemas/<name>.schema.d.ts`, shipped beside each JSON schema).
