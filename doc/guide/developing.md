# Developing the cli

This page is for whoever changes the cli itself. In its own repository the cli runs from its sources,
`node src/cli.ts <command>`, except `tdd`, `gate`, `lot` and `handover` in a linked worktree: they run the main
checkout's build and refuse their own sources.

## Core in the tests

The `schema`, `run`, `fixture` and `explain` tests drive `@dialecte/core`'s own test dialecte. They resolve core
from the built core checkout `DIALECTE_CORE_DIR` names, else from the `@dialecte/core` devDependency, which is a
published range. With neither, they fail.

The cli imports core's types with `import type` from that devDependency rather than declaring its own, and the
import is erased from the build.

## Releases

A release pins published dependencies only: `prepublishOnly` runs `src/release-check.ts` before the build, which
refuses a package.json naming any dependency by a local folder, one line per dependency.

## Hooks

`npm install` in the cli's checkout turns its git hooks on. The commit hook runs `gate --hook` of the judge (the cli
entry whose absolute path `DIALECTE_JUDGE` holds, else the main checkout's build), and `npm run test:hook` runs the
same script. The cli that judges the commit is never the change's own source: `npm run build` in the main checkout
comes first, and a missing build, or a `DIALECTE_JUDGE` that names a missing file, refuses. It checks the lot's tdd
receipts, then `check`, the guard tests and `rules` on the touched files. It runs no whole test suite: CI runs the whole
suite on every push. `worktree add` copies the hooks folder into each new worktree.

In a linked worktree of the cli's own repository, the judging build reads the data it ships from that worktree: `ci
check` and `ci sync` use its CI templates, and `skills check` its `doc/commands/surface.json`. The code that judges
stays main's. A change to both a template and the renderer that the judge's renderer cannot render is refused: make it
two changes. First the renderer learns the new form beside the old one, templates untouched; after it merges and main is
built again, the template uses it. A new template file that a new fact selects takes the same two changes: the judge
knows neither the fact nor the selection, and reads the file as one every package gets. A template that only the judge
holds counts as deleted by the change, and its copy as one to delete, when the worktree's history held it where it left
main (or where a commit it is merging did). Otherwise the worktree's file at that path is its own. When git cannot say,
for want of a merge base with main or a failed read, `ci check` and `ci sync` leave the file, name it and exit 1.

`npm run build` builds into a folder of its own and, once that succeeds, renames each file into `dist/`, so the built
cli is never missing. A build that exits 0 without writing `cli.js` replaces nothing. In the main checkout, the
`post-merge` hook runs it after a merge, such as a `git pull`; a linked worktree, or a checkout without `dist/`, builds
nothing. The main checkout runs the cli as `node src/cli.ts`; from a linked worktree, run `tdd`, `gate`, `lot` and
`handover` as `node <main checkout>/dist/cli.js`.

The build stamps into `dist/` the commit it was made from, and whether `src/` or `tsup.config.ts` held more than that
commit; a `--watch` build always counts as holding more. A built cli whose checkout's `src/` or `tsup.config.ts` are
no longer those of that commit is stale, and `tdd`, `gate`, `lot` and `handover` run nothing. A rebuild may only be
running after a merge, so run the command again first. If it is still refused, run `npm run build` in the checkout
(`npm install` first when `package-lock.json` moved). While that build fails, run the checkout's own sources,
`node <checkout>/src/cli.ts <command>`, and set `DIALECTE_JUDGE=<checkout>/src/cli.ts` before a `git commit`.

A commit or an amend that touches `src/` or `tsup.config.ts` also leaves `dist/` stale, and no hook rebuilds it: run
`npm run build`. A running `npm run dev` keeps the commit it started on, so restart it.

## The gate

The cli gates itself with its own `dialecte.gate` in package.json. `--fast` runs `check`, a scoped `tests` step
(`node src/scoped-tests.ts`, the tests the change can reach) and a scoped `rules` step. `--full` runs `check`,
`skills`, `build`, the whole suite and the scoped `rules` step. The commit hook runs `check`, the guard tests and the
scoped `rules` step after the receipts.

A guard test reads the whole tree or a whole table of the cli, so a change elsewhere can turn it red. A test file joins
by a `// @guard` or ` * @guard` line of its own in its head comment; `node src/guard-tests.ts` runs the tagged files.
Tag only tests that take seconds and spawn no cli. An untagged guard is found only by CI.

## The suite

The suite's setup file clears git's repository variables before any test, so a test's git acts on its scratch
repository only, also when the suite runs inside a commit hook.

The suite leaves no temporary folder behind. A global setup gives the run one temporary folder of its own; at the end
any entry left in it fails the run, named, and the folder is removed.

The `fixture` tests judge every document with core's validator and with `xmllint` (libxml2), which must be
installed; CI installs it. The scl cases run only when `DIALECTE_SCL_DIR` names a built scl checkout and
`DIALECTE_SCL_XSD` names the scl schema's entry XSD on the machine; otherwise they are skipped, and CI does not run
them.

## The lookups entry

`@dialecte/cli/lookups` is the library entry of the lookup answers, built with declaration files. Its declarations
import types from `@dialecte/core`, so type-checking a program that uses it needs core installed or `skipLibCheck`.
