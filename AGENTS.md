# Working on @dialecte/cli

Every coding agent working in this repository reads this file. Notes that hold only for one machine (local
paths, where the standard's text lives, a person's working setup) go in `AGENTS.local.md` beside it, which git
ignores; read it when it exists.

## First commands

<!-- dialecte-skills:session-check -->

At the start of a session, run `node_modules/.bin/dialecte doctor --brief` from the repository root, never through npx: nothing printed means the Dialecte skills are in sync; otherwise each line is a problem with its fix. No such file means this project does not install @dialecte/cli: npm install --save-dev @dialecte/cli.

<!-- /dialecte-skills:session-check -->

In this repository the cli is its own source: run `node src/cli.ts doctor --brief` instead, and
`node src/cli.ts skills sync` when it says so.

## Where the cli runs

In the main checkout the cli runs from its sources, `node src/cli.ts <command>`. In a linked worktree of this
repository (every lot worktree is one), `tdd`, `gate`, `lot` and `handover` run from the main checkout's build,
`node <main checkout>/dist/cli.js <verb>` (`npm run build` in the main checkout first), and refuse the worktree's own
sources; every other command, and every `--help`, runs as `node src/cli.ts`. The commit hook holds the same rule: it
runs the main checkout's build, or the cli entry whose absolute path `DIALECTE_JUDGE` holds (a judge started from a
linked worktree's sources is refused); `npm run test:hook` runs the same script.

## Skills to load

Load `dialecte` first, then `dialecte-contributing` to change this package; to run a lot, `dialecte-lot`.
`node src/cli.ts skills sync` installs them where your agent reads skills. This package owns `dialecte-lot` and
`dialecte-contributing`: their sources are in `skills/`, and a change to a command changes the page that
describes it in the same lot.

## Before writing code

List what already covers the concept: `node src/cli.ts api find "<need>" --source`, `explain`, `--help` of
the command at hand, then a code search. Reuse what fits; a shared helper found wrong is fixed in place, never
forked.

## Answers

Lead with the result; keep a reply short: no repetition, no filler, in whole sentences a person can read in one
pass.

## Code rules

1. Never `any`.
2. Always narrow types.
3. Types in `*.types.ts`, constants in `*.constants.ts`; named functions; object parameters; no `await` inside
   an argument (`node src/cli.ts rules <files>` checks these).
4. Immutable operations: never mutate an input; return new values.
5. Files grouped by concern, not by technical layer.
6. Explicit context: no hidden state.
7. A registry is the one source: help, docs and skills read it, never restate it.

## Definition of Done

Tests first, red before green, co-located with the code.

- In a lot, the engine decides the steps, the checks, the gates and their order: the cli's `lot status <id>` names
  the one next command and `lot prime <id>` briefs a fresh session, each run from where the rule above says. This
  file restates none of them; run what they name. What the gate and the commit hook check is
  `node src/cli.ts gate --help`'s. Outside a lot, `doc/guide/by-hand.md` says what runs.
- A change to a command, a flag or a visible behaviour also updates the command's help definition
  (`src/lib/command-map/definitions/<command>.constants.ts`; a new command also joins `COMMAND_DEFINITIONS` and
  `COMMANDS`), its page `doc/commands/<command>.md` (the block at its top regenerates from the definitions:
  `npm run doc:generate`; the text under it is written by hand; `npm run check` fails on a stale page) and adds a
  changelog fragment `changes/<lot>.md` (`### Added` / `Changed` / `Fixed` ... as in `CHANGELOG.md`), in the same
  change; a page under `doc/guide/` keeps what is no one command's; the README is the npm page and links to the site.
  Only a release edits `CHANGELOG.md` (`dialecte changelog release <version>` folds the fragments).

## Stations

In a lot, each station changes only what its role may change (the role rule in `dialecte-lot`): reviewers change
nothing; the test station changes tests, test data and stubs: a new function or class with its real types whose body
throws `not implemented: <name>`; a constants module is never a stub (its values are the behaviour: a test states the
expected text, the implementer writes the constant); the implementer changes production code in scope and the
changelog fragment; only the lot session deletes.

## Never

- Commit, stage, push, stash, `git reset` / `restore` / `checkout --`, switch branches, or edit under `.git`,
  unless the person asks.
- Write a real person's name or handle in a committed file, test values included (use `reviewer`, `person-a`).
- Name a tool that consumes the package, a coding-agent host or a model in a committed file.
- Put the standard's text, file names or clause numbers in a committed file.
