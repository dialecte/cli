<!-- dialecte-skills workspace -->

# Designing a lot

A design is the plan file a lot's stations read. It is READY when a critic says so, and a critic who has not seen
the engine's own checks run on it is judging the prose only. The engine refuses a plan for reasons no reader of
the prose catches, so the designer runs those checks first and the critic sees them.

## Before a critic may write READY

1. Write the brief (`brief.json`) next to the plan. Its fields: `schema` (1), `feature`, `repository`, `branch`,
   `base`, `goal`, `plan` (the plan file), `scope`, `steps` (each a `title`, a `spec` and its `behaviours`) and
   `lots` (each its `paths` and its commit `message`); optional: `effort`, `summary`, `issue`, `sections` and
   `keep`. Any other key is refused.
2. Run `npx dialecte lot start <brief.json> --dry-run` from the repository the lot targets. It makes no lot and no
   worktree; it runs the same checks `lot start` runs, the wiring table included, and names every fault at once.
3. Fix every refusal line in the plan or the brief, then run it again until it prints `checks: every check passed`.
4. Paste the final output into the critic's brief (below). A critic never writes READY on a design whose dry run
   was not shown to it, and the verdict names the hash of the design file it read.
5. A change to the plan or the brief after a READY (a fold, a ruling) is a new hash: run the dry run again and give
   the verifier its output.

The dry run proves the form of the plan, never that the design is right: the critic still reads the code.

## The plan's wiring sites

The plan holds one `## Wiring sites` table (the engine's page is `dialecte lot`'s help; its rules in short):

- a row names a site that **exists at the base**: a function, class, constant or type declared at the first column
  of a file in the target repository. A site the lot adds has no row; a lot of new files only writes one `none` row.
  Check each name with a search at the base commit before it goes in the table, not at the working tree of another
  branch.
- **one identifier per row**, in backticks, and one file per row. The same name in two files is two rows.
- **one behaviour per site**: the step's behaviours each hold one site's name in backticks, alone. Two sites in one
  behaviour is refused; split the behaviour.
- the table has six columns under one `## Wiring sites` heading, the site and the file both in backticks:

```
| Site | File | Step | Bound | Old export | Note |
|---|---|---|---|---|---|
| `readBatch` | `src/lib/batch/read.ts` | 1 | row | - | |
| `BatchResult` | `src/lib/batch/read.types.ts` | 1 | compile | `BatchResultOld` in `src/lib/batch/old.ts` | |
| none | - | - | - | - | new files only |
```

- a behaviour that holds a site names that site in backticks and **no other site**: any other function or type it
  mentions goes in plain words (the formatter, the result type), never in backticks.
- a step holds at most six behaviours. A site that would be the seventh and whose behaviour changes is held by a
  behaviour of a new step (split the step). `compile` is only for a site the type check binds alone, through an old
  export the table names; a changed function or command is never `compile`.
- every site is in the brief's scope, and every `row` site is held by a behaviour of the step the row names.

## The critic brief

A critic is read-only, runs on the strong tier ([model-tiers.md](model-tiers.md)) and is a different agent from the
designer. Its brief holds:

```
You are the critic of the design <path> (lot <id>), round <n>.
Read: the design, the brief <path>, the code at the base <commit> in <repository path>, and the dry run below.
Dry run (`npx dialecte lot start <brief> --dry-run`, run at <time> on design hash <12 hex>):
  <the whole output>
Check: every claim about the code against the code at the base, with file and line; every row of the wiring table
  against the dry run and a search for the name at the base; the test rows against what the base would do today
  (a row that passes on the base is not a red row).
Write the report to <path>. Findings are blockers, should-fix and nits, each with the file and line it comes from.
The report starts in its opening lines: line 1 is `Design: <hash of the design file you read>`, line 2 is
`Verdict: READY` or `Verdict: NOT READY`, each at column 0 with no title above. Add `Supersedes: <sha256 prefix>` as
line 3 only where a READY answers an older review of the same hash that does not pass. Put no such line further
down; the counts go into the body.
Write READY only when no blocker remains and the dry run shown above is clean for that hash. Never edit the
design. Stop every background task you started.
```

A verify round after a fold gets the same brief with the previous report, the diff since its hash and a fresh dry
run.
