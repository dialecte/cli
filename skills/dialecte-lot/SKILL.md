---
name: dialecte-lot
description: Deliver one lot of Dialecte-scoped work as stations in the order `lot status` names - test writer red, test review, green, review rounds with a findings ledger, an independent review, the landing - alone or with sub-agents, with the brief template, the report shapes and the round cap. In a dialecte package (core, a dialecte, create, cli): whenever a change is bigger than a one-file fix, or the user asks for TDD with a review loop, commit lots or a retro. In an app built on a dialecte: whenever the task changes its Dialecte-scoped code - its local dialecte extension (a verb, a query, a hook), a service or composable that calls @dialecte/* APIs, an extension delivered for promotion - even when nobody asks for a lot, TDD or a review: run it yourself as a sub-loop over that part only, handing back to the app's process at the hand-over. Not for the rest of an app (UI, layout, styling, component renames, reviewing a UI change). Load dialecte with it, and in a dialecte package dialecte-contributing too.
license: MIT
metadata:
  author: dialecte
  version: '0.1.0'
  audience: consumer
---

<!-- dialecte-skills workspace -->

# Delivering a Dialecte lot

A lot is the smallest change that is worth landing on its own: build-safe, tested, documented, reviewed.
This skill runs it as **stations**. Each station is a role: one job, it reads only what the brief hands it,
and it leaves an artifact behind. One agent can play every station in turn; an orchestrator can hand them to
sub-agents. Either way the roles, the commands and the report shapes are the same, and the order is the
walk's: the cli names the station or check to run next (The walk, below), so a retro can compare runs.

**Memory is the artifacts, not the chat.** The plan file, the station reports, the diff and the retro log
are what the next station reads. A decision that is not in one of them was not a decision.

**In a dialecte package** (`"dialecte": { "profile": "contributor" }` in its `package.json`), load
`dialecte-contributing` too: its `references/lot-in-a-package.md` adds the package's own steps to these stations -
the mutation switch, `dialecte rules`, `dialecte contrib` before the hand-over, the landing rules and merge lots.
**In an app**, none of them. There a lot is a sub-loop the app's agent runs by itself for the Dialecte-scoped
part of a task only - the local dialecte extension, the services and composables that call `@dialecte/*` APIs, an
extension meant for promotion: the same stations and the same walk, ending at the hand-over (Landing, below), then
back to the app's own pipeline, which carries on with its own steps and its pull request. The rest of the app's
change (its UI, layout, styling) stays under the app's process and never enters the lot. An extension meant for
promotion is delivered to the package's bar (node-tier tests, the JSDoc of every public function, its docs), so
that promoting it moves the folder and rewrites nothing.

**Which flow lands the lot** is decided by the repository: a **CI-first** repository - main only through
the merge queue, its `.github/workflows/ci.yml` running on `merge_group` with a `ci-ok` job (today the cli and core) - lands the lot
by committing on its branch through the hook and `npx dialecte lot land <id>` (always a draft); CI runs the suite there, so
that landing replaces the full gate and the hand-over, and no rehearsal or merge lot is made:
[references/ci-first.md](references/ci-first.md). Every other repository lands through the hand-over (Landing,
below). The walk follows the repository: `lot status <id>` names `lot land <id>` in a CI-first repository and
`handover write` in the others.

## The walk

Every lot starts from its brief, in every repository, an app's included: `npx dialecte lot start <brief.json>
--dry-run` checks the brief and names every fault at once, writing nothing; the same command without `--dry-run`
publishes the lot folder and makes the lot's worktree. A design is READY only once a critic has seen that dry run:
the brief's fields, the wiring table and the critic brief are on [the design page](references/design.md). From then
on the cli knows the order:

- **`lot status <id>`** prints the lot's state, its station line (`station <what> · round <r>/<cap> · effort
  <level>`) with why, and the exact `next:` command; **`lot prime <id>`** prints the same with the open questions
  and findings, the scope, what the last session did and the lot folder files to read. Run the station or check
  it names; never an order kept in your head or copied from this skill.
- **A fresh driving session** (a new orchestrator, or one renewed when `lot status` says the budget is due) starts
  from `lot prime <id>`, then `lot session <id> start`.
- **A station is recorded** with `lot station <id> start <station>` (`--step <n>` for the test writer, the test
  reviewer and the implementer, `--round <n>` for a review round's reviewer, fixer and adjudicator) and its end:
  the start prints the end command, and for a judging station the verdict words its end takes
  ([references/stations.md](references/stations.md), Spawning one).
- **A start the walk does not ask is refused**, naming the walk's next station, its step or round and why; while
  a check is next, only the station that repairs it starts. Only a person signs a skipped test review or review
  (`lot station <id> skip <station> --step|--round <n> --by <who> --reason <why>`, from the main checkout); no
  one skips an edit station, the adjudicator or the independent review. At effort low the walk asks no test
  review.

What follows describes what each role and each verb does; where it says "when the walk asks", the walk's
`next:` line is the one that asks.

## The stations

| Role                 | Who                                            | Tier                                                        | Reads                                                                                                | Leaves                                                                                                                                                     |
| -------------------- | ---------------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| orchestrator         | the lot owner                                  | strong                                                      | the plan, the user's decisions, `lot status` / `lot prime`                                           | the brief (`brief.json`), one brief per station agent (template in [references/briefs.md](references/briefs.md))                                           |
| test-writer          | own agent                                      | standard                                                    | its brief step, the existing code                                                                    | tests + stubs, proven red by `dialecte tdd red` (its receipts)                                                                                             |
| test-reviewer        | **a different agent**                          | strong                                                      | the tests of the step, the brief                                                                     | a verdict on the tests, before any code                                                                                                                    |
| implementer          | another agent                                  | standard or strong, by lot kind                             | its brief, the tests, the code it changes                                                            | production code until `dialecte tdd green`; an implement report                                                                                            |
| checks               | the lot owner                                  | no agent                                                    | -                                                                                                    | the one `lot status` names: a claim's whole `dialecte tdd green`; a hand-over lot's `dialecte gate --full`, then `dialecte contrib` for a producer package |
| reviewer             | **a different agent**, fresh each round        | strong, both passes                                         | the brief, the diff, the previous version (`git show <base>:<file>`), the rules, the findings ledger | a review report: pass 1 correctness, pass 2 fit, verdict; proposed findings-ledger rows                                                                    |
| fixer                | the implementer in fix mode, or a fixer agent  | standard for wording or naming, else the implementer's tier | the findings                                                                                         | each finding fixed, disagreed (one line why) or escalated                                                                                                  |
| adjudicator          | the reviewer agent, spawned fresh              | strong                                                      | the finding, the fixer's one line, the code                                                          | a ruling the orchestrator records                                                                                                                          |
| independent-reviewer | the independent-reviewer agent, new to the lot | strong, both passes                                         | the brief, the whole lot diff against the base, the rules                                            | a review report over the whole lot, verdict                                                                                                                |
| landing              | the lot owner                                  | no agent                                                    | the lot's files                                                                                      | CI-first: commits through the hook, `lot land`: a draft pull request; else `dialecte handover`: a folder and its card a human runs                         |
| retro                | orchestrator                                   | strong                                                      | reports, loops, the user's corrections                                                               | retro entries; skill edits drafted, applied on approval                                                                                                    |

**After the landing, the pull request is the repository's own.** In a dialecte repository the retro follows
the landing, and the branch reaches main through that repository's landing rules (`dialecte-contributing`). In an
app that consumes a dialecte, the lot ends at the hand-over: what comes after belongs to the app's own process -
its PR skill and template for the pull request, its own retro and clean-up if it has them - and no further
station of this skill runs (no retro, no `dialecte worktree prune`, no dialecte PR or release step). The
hand-over's records (`dialecte lot recap <folder>` prints a PR's details part from them) feed the app's template
only where its rules ask for it. Pushing and posting stay the user's (or wait for their approval).

The Tier column names the kind of model a station runs on, never a model: the tiers, the rules that go with
them (escalate one tier after a failed round, never down-tier a correctness review, effort as a second knob)
and how to learn which model a tier is (`npx @dialecte/cli models`) are in
[references/model-tiers.md](references/model-tiers.md).

Review and fix loop on the same lot until a round approves. **The cap of review rounds is the engine's**: `lot
risk <id>` prints it with the risk class it derives, and `lot snapshot` refuses a round above it (Rounds, below). A
round beyond the cap is a person's go-ahead, never the orchestrator's: a finding the last round acts on is fixed,
then the fix and the open rows go to the user, who decides whether one more round checks it. Findings that keep
coming past the cap mean the plan or the brief is wrong.

## The orchestrator: what the plan and the brief settle

Before the test writer, the plan holds what the tests will pin; a gap found by a reviewer costs a round.

- **Discovery first**, before any test or code: list what already covers the concept with the whole cli
  surface - `dialecte ask` for each open question (it answers a question; it does not list what covers a
  concept), `api find` and the API index, `explain`, `schema`, `fixture`, `standard find` / `show`, the
  package skills - then a code search for what they do not index. The list goes into the lot's `decisions.md`,
  each hit reused or with why not; a shared read found wrong is fixed in place, never forked. Reviewers check the
  diff against that list. The list records evidence: it never limits what a station may use.
- **An automatic destructive action** (a command or hook that deletes, moves or resets without the person
  running it): the brief opens with its invariant - "never <act> on <thing> unless it is proven <X>, <Y>, <Z>" -
  and a list of adversarial cases written before the tests: for checkouts, other lots, reused or switched
  worktrees and branches, locks, live processes, links; for content, what the target touches, references to
  it, a target emptied and refilled; for both, concurrent runs and an interrupted step. Where proving costs more than
  asking, print the command for the person instead of acting. Keep rules alone let every round find one more
  state.
- **A step that removes content** (a prune, a redaction, a dedupe): a preservation check per unit (file, page,
  element) proves only the targeted content went, loss counted per unit and never by a summary that hides a
  one-off, and a boundary case (the target touching what must stay) is written before the code.
- **A rename across many cases** (an output prefix, a message: behaviour, so never an exempt lot): the
  test-writer brief states the mapping as a rule (`<call>` → `<expected text>`) and asks for one audit pass
  of every touched file against it before `tdd red`; a text replace without it swaps names in both directions.
- **The standard** (a lot whose rules come from a standard the code implements):
  [references/standard-check.md](references/standard-check.md) - how it is read, the cross-check for a
  decision, and what the station records for the hand-over card (`dialecte lot standard`).
- **A tooling lot with shared state or an external tool**: the plan carries the store's transition table, its
  invariant and the interleavings, the test-writer brief asks one forced-order test per interleaving, and the
  hand-over folder gets a `SMOKE.md` with the lot's one real run; how and where that run happens, and citing
  third-party values: in a dialecte package, `dialecte-contributing` references/traps.md, Tools with shared state.

## Test writer, test reviewer, implementer

A test written after the code can be shaped to please it, so `tdd` keeps receipts: a case is proven red before
production changes and green after. Each step of the brief (3-6 behaviours) has three roles; the walk names
which one runs now, and the cli keeps the receipts:

- **Test writer** (own agent, `standard`; station `test-writer`). Reads the brief step and the existing code
  only. Writes the step's tests from the spec and, where the code does not exist yet, stubs: a stub is a new
  function or class with its real types whose body throws `new Error('not implemented: <name>')`; a constants
  module is never a stub: its values are the behaviour, a test states the expected text and the implementer
  writes the constant. Each test calls the code under test inside an `expect(...)` that a matcher completes
  (`expect(x).toBe(...)`; a bare `expect(x)` asserts nothing). A new test helper sits in a test folder: `tdd red`
  refuses, before any run, a source file the lot adds outside one that imports a test runner or test code. It
  removes every focus marker (`.only`, a table case's `only: true`) before the red: `tdd red` refuses a file that
  holds one. Then `npx dialecte tdd red`: it runs every case of the changed test files; each new or changed case
  must fail on an assertion, on the stub's error inside `expect(...)`, or on an error existing code throws there
  (a bug the test pins). A snapshot test gets its snapshot written by the test writer before the red (runs never
  write one). A case that passes ("it ran green: this test proves nothing yet"), or fails on a missing export, a
  type or syntax error, a timeout, or a stub thrown at import or before the assertion, is refused with its kind;
  a refusal records no red of its file: fix the test, never the code. A red freezes each test file without a
  refusal; a changed helper, fixture or snapshot is frozen only by a red of a file that depends on it (imports it
  - relative, tsconfig `paths` or vite alias, through barrels - names it, or owns the snapshot; an import that
    looks local and resolves nowhere refuses the file). A red case whose test code it changes afterwards (a test
    review's `back` included, a type-only edit too) is declared first with `lot revised <case|file> <reason>`,
    inside its test-writer station, then `tdd red` judges it again. Its report is the `tdd red` output.
- **Test review** (a different agent, `strong`, read-only; station `test-reviewer`). Reads only the tests
  against the spec, before any code - the changed helpers, fixtures and snapshots too: does each pin a
  behaviour of the brief, would a plausible wrong implementation fail it, does every `expect(...)` have a
  matcher, is a behaviour of the step left without a test. Its end carries the verdict word its start line
  names: `approve`, or `back` with the findings, which sends the step to the test writer again (after three
  backs the walk asks the person).
- **Implementer** (another agent: station `implementer`, or `implementer-strong` by lot kind, which the walk
  takes as the implementer). Changes production code only, until `npx dialecte tdd green` passes: every case of
  the step with its red receipt, its test code as the last red run froze it, production changed since its red,
  and green. A test it finds wrong: it ends its station `--verdict back` with the reason, and the walk names the
  test writer; it never weakens, skips or deletes a test, and never runs `tdd red` itself. When it did edit a
  test (or a helper, a fixture, a snapshot) and `tdd green` refuses it, it **undoes its own edit by hand first** -
  puts back the text the test writer wrote, no git command - then hands the case back with the reason. It formats
  only the files it changed, naming them to the package's formatter (`npx oxfmt <file>...` in a dialecte package),
  and never reflows a line by hand to match a neighbour: the format check accepts what the formatter writes.

What the cli guarantees, and what it only makes visible: `tdd green` and the gate refuse test code
changed since the red run that froze it, a case whose own test call changed since its receipt, a green
with nothing changed in production, and new or changed test code never proven red. A red case whose test code
changed since its red, with no green yet, is judged on the lot base when a `lot revised` entry names its file
(red there: flagged `red on base`), else refused naming the changed files; `tdd green` refuses a red that a
sibling's freeze outdated and names the route (`lot revised` inside a test-writer station, then `tdd red`). A
case the base cannot run, because it needs a module, an export or a key of an exported object the lot adds, is
declared by its own name, `lot revised '<file>::<case>' <reason>`, in the test-writer station, then `tdd red`
records it `revised`; under a file entry it is refused, naming that form. A case that can be red is made red:
the form never converts an assertion. A
green case kept at a later red run whose test code changed around it is flagged `test code changed around it`
(the honest next step, a case added to a green file, shows it too). The receipts live in the worktree's git
folder: an agent with a shell can still write them by hand, so they are evidence, not a lock. What looks like
cheating is shown, not hidden: every refusal is kept in the ledger; a red, or a first green, taken while
production is back at an earlier content is flagged `rollback` and never counted; a green case made red again at
the same production is flagged `red after green`; `tdd status`, the gate and the hand-over card print the flags.
What it cannot see: a deliberate throw in production looks like a stub; code written first, hidden, then a
red taken at the base state cannot be told from an honest red (at the first step the red's production is
the base's). The review reads the diff for those.

`npx dialecte tdd status` shows each case: red, green, unchanged, missing receipt, test edited after red; the test
code changed since its freeze; the cases the change deletes. The gate's `tdd` step and the commit hook check the
receipts: every test-code file of the change as frozen, every new or changed case red then green (or unchanged),
the flags and deleted cases listed.

**The claim of a step is a whole `tdd green`.** When the implementer ends, the walk asks for its claim to be
checked: `npx dialecte tdd green` naming no file or case. It runs every case of the changed test files and, in a
lot's worktree whose package declares `dialecte.gate.hook`, first runs that list's steps that count no tests
(`lot status` of a CI-first lot names them on its `local tests:` line), scoped to the base as the commit hook runs them, and stores them as the
hook's record. A green naming a file or a case is for iterating; it never stands for the claim, since the other cases and the hook steps stay unchecked. While iterating,
run what helps on the touched files (the related tests, `check`, which type-checks the tests; in a dialecte
package `dialecte rules` where no hook list runs it). The whole suite runs in CI, or at a hand-over lot's full
gate ([references/ci-first.md](references/ci-first.md)).

**Exempt lots.** A lot that changes no behaviour - a wording, a rename nothing outputs, a doc-only or a
CHANGELOG-only lot - has no red to prove for its change. `npx dialecte lot exempt <reason>` declares it: it writes
the exemption to `.dialecte/lot.json` at the package root of the worktree, a file that is the engine's record and
never written by hand, and that is never committed (the hygiene and the hand-over leave it out). The gate's `tdd`
step then passes with the reason and what the change touches ("exempt: <reason> (n production files, m test files
changed)"), and the hand-over card prints the same. A lot started with `lot start` still walks a test writer and a
`tdd red` per brief step (a brief has at least one step, and `lot land` refuses a walk that still asks a step
station), so a lot that changes no behaviour carries a guard test: a source-scan test that pins what the change
makes (the reworded text, the new name), proven red on the base with `tdd red` and green after the change with
`tdd green`, like any step. `lot exempt` only lets the gate's `tdd` step pass; it ends no station of the walk. A
guard that already passes on the base pins nothing the change adds: rewrite it, never `lot accept` it. A lot that
changes behaviour is never exempt, however small. A single case may be accepted without a
red instead, with `npx dialecte lot accept <case> <reason>` in the lot's worktree, which needs engine evidence for
the case: a round red (a fix's new test whose red was taken on the reviewed round's snapshot, Fix mode; the
reason quotes that red), a pass on the lot base (a new test of behaviour that already exists and that the change does not add), or a person, for a
case with no red receipt (`--by <who> --lot <lot>`, from the main checkout). A case with a red receipt is refused:
it can be proven, and an edited test goes back to the test writer (`lot revised`, then `tdd red`). An accepted
case passes `tdd red`, does not block its file, and the gate and the card list it with its reason. A case moved by a
split or a rename of its test file or describe keeps its red receipt without a person: declare it with `lot moved
<from> <to> <reason>` (in the lot's worktree), then `tdd red`. Moves chain (a `from` may be the `to` of another
entry; a loop is refused) and carry an accept along to the last case; an accept of a revised case the store no
longer backs reads `retired: revised`. Chains and carried accepts are for case entries: a file
entry is one hop and carries reds only. A case that left the change keeps its red receipt;
a person retires it with `lot gone <case> <reason> --by <who> --lot
<lot>`, from the main checkout.

One agent playing every station (no sub-agents) takes the same walk and the same commands.

Before touching code (the implementer; the test writer does the same before its tests):

1. Read the brief. Check it against the code as it is now: a brief written before an earlier lot landed
   can assume things that changed. A contradiction stops you: say it, do not reinterpret the plan.
2. `git status -sb` in your worktree: right branch, clean (or dirty only with your own earlier work).
   Note the HEAD sha for your report.
3. Load `dialecte` (and `dialecte-contributing` in a dialecte package); run the reuse ladder before writing anything,
   starting from the lot's discovery list in `decisions.md` (the orchestrator's).

Then, within the step:

- **Red** is the test writer's `tdd red` output: each case failed for the right reason - an assertion,
  not a missing module (the stub carries the real type). Its lines are the report's `Red seen`.
- **Green**: the minimum production code, one case after the other, until `tdd green` holds them all.
- A case that passes before any code is refused at `tdd red`: it proves nothing yet. Never show a red by
  breaking the code afterwards: the test goes back to the test writer.
- Only the lot's scope. A refactor outside it is a new lot, said out loud.

A **skill text change** is code too: when the lot changes what a skill tells agents to do (a new command to
run, a rule), it goes through the [skill-eval loop](references/skill-eval.md): the case first, runs with and
without the change on the standard and the strong tier, a blind separate grader, repeats, a benchmark against
the current skill, verdicts in the lot folder. Then `skills:generate` and `skills:check`.

Report (exactly this shape):

```
Lot <id> done - <what it does, one line>
Base: <branch> @ <sha>
Files: <list>
Tests: <n> passing of <m> table cases - command: <the exact command, unfiltered>
Red seen: <the `tdd red` line of each case: case, kind, failing message>   (one line per behaviour)
Gates: <the lines the check `lot status` named printed (a whole `tdd green`: its hook steps and cases), with their counts; where no hook list runs it, the `dialecte rules` line with its counts>
Skill evals: <case: pass rate with / before, runs per configuration; benchmark and verdict paths>   | n/a
Deviations from the brief: <none | what and why>
Open questions: <none | ...>
```

Where no hook list runs `dialecte rules`, the claim's evidence includes its result on the touched files: every error
fixed and every warning answered (fixed, or the report says why the shape is right).

## The checks

The counts decide, not the summary. Run the check `lot status <id>` names, from the package root, and paste the
lines it printed in the report. What each verb does:

- **`dialecte tdd green`**, whole (no file or case named): the claim of an implementer or a fixer. In a lot's
  worktree whose package declares a hook list it first runs that list's non-test steps, as the commit hook will;
  a failing step refuses the green with the step's lines, and no receipt is written. In a dialecte package
  `dialecte rules` runs there when the hook list holds it, else run it on the touched files and fix its errors
  before the review (`dialecte-contributing` references/lot-in-a-package.md).
- **`dialecte gate --full`**: the package's full Definition of Done, at a hand-over lot's close, after the last
  edit, when the walk asks it (for a producer package `dialecte contrib` follows it). A CI-first lot never runs it:
  CI runs the suite, and `lot approve`, a person's step, reads the `ci-ok` check green at the exact head.
- **`dialecte gate --fast`**: the hygiene, the counts and the reuse, a verb a person may run by hand (the walk
  asks it only of a worktree whose cli writes no step events, reading that worktree's gate records; where the cli
  records nothing at all the walk asks no check). It starts with the worktree's hygiene (nothing staged,
  the stash as it was when the worktree was made, every new file declared: one `--declare <path>` per new file or
  folder of the lot), then runs each step unfiltered and prints one line per step with the counts the step itself
  printed.

What the gate and `tdd green` judge for you, and what you read in their lines:

- Every command that decides a check runs **unfiltered**: an output-compacting shell wrapper can print a green
  summary for a run that tested nothing. Read the real summary line.
- **Zero tests, or no count, is a failed check.** The passing count must reach the number of table cases you
  wrote; fewer means some never ran (a collect or type error in the test file).
- The type-check must cover the tests (the package's `check`, or its test tsconfig): a solution
  `tsconfig.json` checks nothing.
- A red run that does not fail is not red: fix the case before writing code.

The orchestrator checks the report shape before the review: a report without `Red seen` lines or with `Tests`
not counted against the cases goes back to the implementer, not to the reviewer. The gate's `tdd` step (after
the hygiene) and the commit hook fail on a new or changed case without a red receipt and a later green one,
listing them: the missing receipts go back to the test writer (no red) or the implementer (no green).

## Review

The reviewer did not write the code and does not take the implementer's report as truth. Read-only.
Inputs: the brief (the spec), the diff of the lot's files, the previous version of each file, the rules
(the repository's code rules and Definition of Done - `dialecte-contributing` in a dialecte package -,
`dialecte` reuse ladder).

**Pass 1 - correctness** (always first): logic, edge cases, async and error handling, a behaviour changed
without a test, a test that passes for the wrong reason (weak assertion, a matcher that ignores what the
spec cares about, an XPath matching another element), types that the next lot cannot use without casts,
a contradiction with the brief or the plan. An exempt lot: does its reason match the diff (a "wording"
lot that changes an expected value or a production branch is not exempt)? Each accepted case: does its
reason match the diff (the behaviour really exists at the base, a red on `round-<n>/` is the one the fix report
holds, with its failing line)? Each revised case: does the edit keep what the case proved? Each flag the gate
prints: why it happened.

**Pass 2 - fit**: does it do what the brief said, no more; did it hand-roll something the API, a hook or
a helper already provides (name the existing method); the code rules (named functions, object
parameters, `*.types.ts` / `*.constants.ts`, no nested `await`, full names, no `any`); docs, CHANGELOG
and skills updated in the same lot; generated files untouched; a hand-written commit or merge script in the
hand-over is a finding (hand-overs go through `dialecte handover`, which writes the folder and its card), not a
script to review line by line. Three findings that matter beat ten that do not.

### Rounds

Each round is a **fresh agent** (unanchored by the previous verdict) and each finding carries a severity:
**blocking**, **should fix** or **nit**.

**The risk class and the cap are the engine's.** `lot risk <id>` prints the class it derives from the diff
(`high`, `medium`, `light`) with its reasons, the effort and the cap of review rounds: the higher of the
effort's class and the derived class sets it (light or low 1, medium 2, high 3; no effort recorded, 1). `lot
snapshot` derives the class again and refuses a round above the cap; a round beyond it is a person's go-ahead
(`lot snapshot <id> --round <n> --beyond-cap --by <who> --reason <text>`, from the main checkout), and only a
person raises the cap (`lot risk <id> --effort <level> --by <who>`, from the main checkout). What the last round
still acts on is the skill's, by the class `lot risk` prints: blocking and should fix for `high` or `medium`,
blocking only for `light`; anything below is logged as a follow-up. The findings ledger opens with the line `lot
risk` printed (class, effort, cap), followed by that last-round floor and the beyond-cap rule (Before round 1,
below), and every reviewer brief names the round as `round <n> of <cap>`. A finding
keeps its severity whatever the round: a fix found wrong, or a row a later fix reopened, carries the severity of
the row it breaks, and the last round acts on it even below its floor (a broken fix is never logged and left in
the lot).

**Before round 1** the orchestrator opens the lot's findings ledger, `findings-ledger.md` in the lot folder that
`lot start` made (a plain hand-over folder for a lot outside the store), holding the `lot risk` line and, under
it, what that class's last round acts on (anything below logged as a follow-up) and that a round past the cap runs
only on a person's go-ahead (`lot snapshot <id> --round <n> --beyond-cap --by <who> --reason <text>`; the snapshot refuses it otherwise); the round-1
reviewer brief carries the same two lines with its `round 1 of <cap>`. **When
the walk names a round's snapshot** (`next: dialecte lot snapshot <id> --round <n>`), take it before that round's
reviewer starts: `lot snapshot` copies every file `git status` lists in the lot's worktree as changed or untracked
to `round-<n>/`, the deletions and the old path of each rename to `round-<n>.deleted` (beside the copy, never in
it), HEAD to `round-<n>.base`; it is refused while an edit station of the lot is open (end it first). A copy, not
a patch: nothing to apply, binary files included. The lot stays uncommitted until its landing, so HEAD is the base
for the whole loop: these snapshots are the only refs the later rounds have. Every round gets one, round 1 and a
verify-only round included: without it a throwaway worktree holds the only copy of that round's state, lost when
the throwaway is removed. `dialecte lot delta <id> --round <n>` reads it.

- **Round 1 - full review**, blind to the implementer's conclusions, every severity. The checklist, each angle
  answered even when empty: correctness; test soundness (each test fails for the right reason); **the
  consumer's view** - build the package and read what a consumer receives: the built `dist`, the emitted
  `.d.ts`, the docs (a fix that worked from sources was a no-op for every consumer once the bundler copied the
  dependency into `dist`; only the reviewer who built the package saw it); the code rules; docs and
  CHANGELOG against the code.
- **Later rounds - delta review**, given the findings ledger. A round before the last reports blocking and should
  fix, nits optional: the orchestrator fixes such a nit in the lot or logs it as a follow-up, and records which in
  the findings ledger. The last round reports what its class acts on; anything below is logged as a follow-up, not
  fixed in the lot. A finding the last round acts on is fixed; the round that would verify the fix is a person's
  go-ahead (above). The floor rises so the rounds converge. The review has three parts:
  - (a) **Each fix verified on the old code.** `dialecte lot delta <id> --round <n> --worktree` makes the
    throwaway worktree holding `round-<n-1>/` (the fixer's, when it made one: Fix mode, reused, never a second)
    and prints its removal command; the orchestrator passes its path. The reviewer copies the fix's new test file
    in and runs it: it must fail there and pass in the lot's worktree. Without a throwaway worktree the reviewer
    reads the snapshot and says the guard was **reasoned, not run**; the ledger keeps that word (`fixed <n>
    (reasoned)`), never a plain `fixed <n>` for a guard nobody ran.

  - (b) **Only the fix diff and its blast radius**, starting from the fixer's blast-radius line of each fix
    (Fix mode, copied into the ledger): does the fix widen, exclude or replace more than its finding needed, and
    does it reopen a row it did not name (a fixed exclusion that is now too wide, an earlier fix it replaced)?
    Then the diff, per file of either snapshot or of the lot now, read-only. `--no-index` exits 1 on
    differences and on a missing side alike, so pick the form by where the file is:

    ```
    # in round-<n-1>/ and in the worktree
    git diff --no-index --no-color --no-ext-diff <folder>/round-<n-1>/<file> <worktree>/<file>
    # not in round-<n-1>/ and not in round-<n-1>.deleted: it was at the base then
    git -C <worktree> diff --no-color --no-ext-diff HEAD -- <file>
    # new since round n-1 and absent from the base, or listed in round-<n-1>.deleted
    git diff --no-index --no-color --no-ext-diff /dev/null <worktree>/<file>
    # in round-<n-1>/, gone from the worktree
    git diff --no-index --no-color --no-ext-diff <folder>/round-<n-1>/<file> /dev/null
    ```

  - (c) **One line naming what round 1 did not look at.**

**The findings ledger** (`findings-ledger.md` in the lot folder) is the lot's memory across rounds. Only the
orchestrator writes it, with
`dialecte lot finding <id> --round <n> --severity <blocking|should-fix|nit> --at <file:line> <finding>`
(a new row, `open`) and
`dialecte lot decide <id> <finding> <open | fix-to-verify | fixed <round> [note] --by <who> | accepted <reason> | logged <where>>`
(the ledger row spells the state `fix to verify`; `fixed`, `accepted` and `logged` run from the main checkout,
`open` and `fix-to-verify` in the lot's worktree, as `lot` help's places list says). `fixed` is signed: a person or
the orchestrator (the bare word `orchestrator` is taken); a lot session, a station and an agent label
(`orchestrator-4`) are refused. The cli writes neither the `lot risk` line nor
`reopened`, and its `fix-to-verify` carries no blast radius: write those by hand, or keep the blast-radius lines
in a fixes file beside the ledger. Reviewers propose rows. One row per finding: id, round raised, severity,
file:line, state - `open`, `fix to verify - <blast radius>` (the fixer says fixed; its blast-radius line comes with
it), `fixed <n>` (n = the round that verified the fix; `fixed <n> (reasoned)` when the guard was not run),
`reopened <n> by <id>` (a later fix broke it again), `accepted <reason>`, `logged <follow-up>`. Every reviewer
reads it; a finding fixed or accepted is not raised again unless the fix is wrong. It is never committed nor
caught by the hygiene. After the landing, the retro reads the ledger and the snapshots first; `worktree prune`
and `lot prune` list what the lot left, each with its command.

The reviewer's station starts `lot station <id> start reviewer --round <n>` once the round's snapshot is taken,
and ends with the command its start printed, carrying its verdict word at `--exit 0`. Report:

```
## Review - lot <id> (round <n> of <cap>, <risk class>)
Scope: full | delta against round-<n-1>/     Not looked at by round 1: <one line>   (later rounds)
**Pass 1 (correctness)**
- <id> <severity> <file:line> - <what is wrong> - <why it matters>   | nothing
- <id> blast radius: <what the fix widens, excludes, replaces> - holds | <new id> (later rounds)
- <id> fix verified: <the guard> fails on round-<n-1>/, passes now (run | reasoned) | <what is wrong with the fix>   (later rounds)
**Pass 2 (fit)**
- <id> <severity> <file:line> - <finding>
**Proposed findings-ledger rows**: the new ids above; <id> -> fixed <n> | fixed <n> (reasoned) | fix wrong | reopened <n> by <id>
**Verdict**: approve | fix-then-repass (a finding at or above this round's floor open)
```

When the last round under the cap ends `fix-then-repass`, the fix is made and the open rows go to the user: one
more round runs only on a person's `--beyond-cap` go-ahead.

## Fix mode

For each finding: **agree** (fix it, with a test when behaviour changed), **disagree** (one line why, do
not fix), or **needs the user** (it reopens a decision). Report per finding: fixed / disagreed / escalated.
You never drop a finding on your own: disagreements go back to the orchestrator, who sets each state in the
findings ledger (`fix to verify - <blast radius>`, `accepted <reason>`, `logged <follow-up>`, `reopened <n> by
<id>`) before the next round.

The fixer's station starts `lot station <id> start fixer --round <n>` after a review round's
`fix-then-repass`, and `lot station <id> start fixer`, with no `--round`, after an independent review's (the start
line `lot prime` prints is the source). It ends `--verdict disagreed` when it disagrees with a finding (after a
review round the walk then asks an adjudicator; after an independent review it asks none: the end is recorded, the
claim is checked as any fixer's, and the orchestrator rules the finding in the ledger), else `--verdict fixed`; "needs the user" is a report line the orchestrator takes to the
user. Its claim is checked as an implementer's: the whole `tdd green` the walk names.

**Every fix reports its blast radius**, one line under its finding: what the fix widens (a pattern, a list, an
include, a type that now matches more), excludes (what it now skips or no longer accepts) or replaces (the earlier
code or fix it takes the place of), and which findings-ledger rows it touches - its own, and any other row whose
code it changes, an earlier fix above all. A fix that touches nothing else says so: `blast radius: none beyond
<id>`. The orchestrator copies the line into the ledger row (`fix to verify - <blast radius>`); the next round's
reviewer starts there. A fix's own new finding is the usual way a round fails to converge: a too-wide exclusion
that fixes one finding and hides another, a fix that undoes an earlier one.

**The red of a fix's new test comes from the tree the round reviewed, never from production put back.** Write the
test before the fix and take its red with `npx dialecte tdd red` while the code it pins is still the reviewed one.
When production already holds the fix, run the new test where the old code still lives: `npx dialecte lot delta
<id> --round <n+1> --worktree` (n = the round whose findings you fix) makes a throwaway worktree holding
`round-<n>/` and prints its removal command; copy the new test file in, with the test code it imports that the
round changed, run it there - it must fail on its assertion - and in the lot's worktree, where it passes. The
report says the red was taken on `round-<n>/`, with the failing line, so the case is accepted on that round red
(`lot accept <case> <reason>`, the reason quoting it), never as a test-first red. The throwaway's path and removal
command go to the orchestrator: it is round n+1's throwaway too (same branch), passed to that reviewer, removed
after it. Never edit production code back to the old behaviour, not even for one run: that red proves the test can
fail, not that it came first, and `tdd` does not count a red taken while production is put back (`rollback`).

```
<id> fixed | disagreed: <why> | needs the user: <the decision>
  blast radius: widens <...> | excludes <...> | replaces <...> | none beyond <id>; ledger rows: <id>, <id>  (fixed only)
  red: tdd red before the fix | on round-<n>/ (throwaway <path>): <failing line>  (fixed with a new test only)
```

## Adjudication

When a review round's fixer ends `disagreed`, the walk asks an adjudicator for that round (`lot station <id> start adjudicator
--round <n>`): a strong agent - the `reviewer` station agent, spawned fresh, that judged none of the round - reads
the finding, the fixer's one line and the code, and ends `answered` with its ruling. The orchestrator records the
ruling in the findings ledger (`lot decide`: `accepted <reason>` when the fixer is right; else the row stays open
for the next round); then the walk asks the round's claim. This is not the adjudicator of a standard's reading
([references/standard-check.md](references/standard-check.md)), which settles a disagreement between readers of a
standard.

## Independent review

After the review rounds the walk asks one more review by an agent new to the lot: after the last edit in a
CI-first lot, after the full gate (and, for a producer package, `contrib`) in a hand-over lot (`station independent-reviewer`). It is
played by the `independent-reviewer` station agent, spawned fresh, that played no other station of the lot: it reads the whole
lot diff against the base with the round-1 brief and checklist (both passes), blind to the rounds' verdicts and
the ledger's states, and ends `approve` or `fix-then-repass` (`lot station <id> start independent-reviewer`, then
the end its start printed). Its findings go in the ledger at its own round (one past the last snapshot round;
`lot finding` accepts it above the cap). On `fix-then-repass` the walk asks its fixer, started with no `--round`
(Fix mode), then that fixer's claim, then what the walk names (in a hand-over lot the full gate again), then an independent review again. In a CI-first lot reopened after its
landing, an approving reviewer end of the last reopen round, after the last edit, stands for it.

## Landing

**In a CI-first repository the landing** is [references/ci-first.md](references/ci-first.md): once the walk
names `lot land`, the lot owner commits on the lot branch through the hook, runs `npx dialecte lot land <id>` and
reports the draft pull request. Nothing below applies there. In a hand-over repository, once the walk names
`handover write`:

Write only the lots file and run
`npx dialecte handover write <lots.json>`: it writes the hand-over folder and prints its card. Never a
hand-written script, nor a file per commit. When the repository has a commit hook (`core.hooksPath`),
rehearse first with `npx dialecte handover run <folder> --rehearse`: a scratch clone holding your tree, the
hooks folder and `node_modules`, so the hook runs as it will for the user. Rehearse a heavy hook while another
suite loads the machine, or at least note the load at rehearsal time (`uptime`) after the card: a quiet
rehearsal hides a time bound that fails under load.

**A check's result belongs to the tree it ran on.** Every gate and hook result is recorded with what it checked -
the tree, the installed lock, the linked `file:` dependencies and the command - and a run with the same key
answers from that record instead of running again. A suite run on a tree that already passed it finds nothing
new; the repeats are what costs: a lot that merged once ran the same suite four times (lot rehearsal, lot commit,
merge rehearsal, merge commit). So:

- A second `gate` of the same mode on an unchanged tree runs its hygiene and `tdd` step (they read the worktree,
  not the tree), then answers the rest from its record (`reused: gate --full green on this tree ...`). Run it when
  you want its lines; never `--no-reuse` "to be safe": an edit, a lock, a linked dependency already make a new key.
  `--no-reuse` is for when the person asks, or when something outside the key changed (a machine fault you suspect).
- `handover run --rehearse` decides per lot and prints why (in a dialecte package, its rules are in
  `dialecte-contributing` references/landing-changes.md). Those lines are the output of that run (and its `rehearsal.json`), not of `handover show`; keep them as the cli printed them. Never add `--full` to force a rehearsal the cli
  skipped, and start no load for it. A lot it does rehearse runs under load as above.
- The real commit's hook always runs, whatever the records say: it is the person's last net. Nothing passes
  `--no-verify`.

**Reporting READY.** The message to the user points at the hand-over instead of carrying it: `READY`, then
`cd <worktree> && npx dialecte handover show <name>` (the card recomputed read-only from the records, current
whenever the person reads it) and `npx dialecte handover run <name>` (the command they run) - never a pasted or
retyped card, which goes stale as soon as a record changes. The card is the engine's to print: `MESSAGE.md`, or
the message itself, carries the two commands and the hand-over's name, never its own copy or paraphrase of a part
of the card - no gates line, no test count, no list of commits, files or messages ("two commits: the code, then
the CHANGELOG" is a retyped card too). After it: what was not verified, and one usage line
(the lot's sub-agent tokens, in total and by station: [references/retro.md](references/retro.md)). A refusal is a
finding: fix the file or the message, do not loosen the lots. Before reporting, stop every background task you
started and check with `ps` that none is left: a forgotten wait loop holds the worktree, and `lot close` keeps it,
for as long as it runs. `npx dialecte handover list` shows every hand-over waiting on the machine.
Never commit, push, stage, or touch a repository's index while a hand-over may be waiting.

## Retro

Facts first, then improvements: [references/retro.md](references/retro.md). Every correction the user
made, every review round that found something an earlier station should have caught, every false green.
Each finding names the smallest change that prevents it and its category (skill, tooling, knowledge,
one-off). Skill edits are drafted as before/after and applied only with the user's approval; a skill
that is rewritten every retro never settles.

## Orchestrating with sub-agents

- One implementer per independent concern, **each in its own git worktree** cut from a committed base
  (never from uncommitted work): `lot start` makes the lot's own; another one is made with `npx dialecte
  worktree add <repository> <branch> [--from <ref>]`, which copies the hooks folder and `node_modules` and writes
  the hygiene baseline in one step. Never `git worktree add` plus copies by hand. Concerns that touch the same
  files are one implementer, or run in order.
- **When an agent hands back** (implementer, fixer), run the command `lot status <id>` names in its worktree,
  before anything else: for a claim, a whole `tdd green`. That command is the first one in the worktree: no
  `git status`, `git stash list` or `ps` comes before it. A refusal is a finding: look with the read-only commands
  it prints and report it. Only then the read-only checks: a staged file or a stash added since the worktree was
  made, whatever wrote it and whatever command shows it (`git stash list`, the hygiene of `gate --fast`), is a
  finding too: look with read-only commands (`git stash list`, `git stash show`) and report it; never repair it
  with a git command that writes. Then check with `ps` that no task the agent started is still running in its
  worktree: one left is stopped and reported. A stash or a stray process found holds that lot's review: spawn no
  reviewer and let none already running go on, until the person decides.
- Write each brief from [references/briefs.md](references/briefs.md): the brief is the agent's whole
  context; synthesise, do not say "based on the findings". Every brief carries its lines for all stations
  (nothing under `.git` by hand, no workflow without the user's opt-in, no `rm` on a variable path, files
  edited with the edit tool, a rewriting script reads before it opens for writing, no ad-hoc file-writing
  script with a lot's worktree as its working folder: it runs from the scratchpad or the hand-over folder; no
  real person's name or handle in any file, test values included; every background task it started stopped,
  checked with `ps`, before it reports).
- Each station agent is defined once, for every host, in [references/stations.md](references/stations.md):
  its tier, its access (`read`, `review`: runs commands but edits nothing, `edit`) and its role (`test-writer`,
  `test-reviewer`, `implementer`, `implementer-strong`, `reviewer`, `independent-reviewer`, `fixer`, `eval-runner`,
  `grader`, `standard-reader`, `searcher`); the walk's `adjudicator` is played by the `reviewer` agent, spawned
  fresh. The test writer edits tests and stubs; the test reviewer reads; the implementer keeps every
  edit tool, the freeze of the tests is `tdd green`'s and the gate's. A host with an adapter spawns the station's
  own agent, whose file sets the model and the tools, so the spawn names neither (Per host, below). Without one,
  spawn a general sub-agent on the station's tier ([references/model-tiers.md](references/model-tiers.md)),
  restricted to its access, its prompt holding the station's section before the brief. Note the tokens of each
  completion notice against its station as it lands: the ledger the retro and the hand-over message report. When a
  station runs well above the lot's other stations, tell the user then, not at the end.
- Spawn the reviewer only when the walk names it, after the implementer's report; give it the brief, not the
  implementer's conclusions. You review too: read the diff yourself before accepting a verdict.
- Runs use the runner's defaults, whoever else shares the machine: no `nice`, no worker cap added on the
  command line (a config's own setting, such as mutation tests' measured concurrency, is the runner's default), no
  `--no-file-parallelism`, no lock - unless the user asks to limit, for the time they say. A failing run is rerun
  once, the same command with its `--project` flags, on its failing files with `--no-file-parallelism` (the gate
  does it on its test steps): a pass
  there is a flake, a finding fixed at its cause, never a reason to throttle; a failure there is real
  (in a dialecte package, `dialecte-contributing`, Definition of Done).
- After the user merged: `npx dialecte worktree prune` lists the merged worktrees and branches, the
  committed hand-over folders and the rehearsal clones, each with its command (a worktree just made, one
  holding ignored files, an unmerged branch are kept, with why). `--yes` asks for a confirmation on a
  terminal and refuses without one: hand the printed commands, or the `--yes` command, to the user, each
  with its absolute `cd`. Never remove a worktree, a branch or a hand-over folder by hand.
- Never predict a sub-agent's result; wait for its report - up to its deadline (below), not forever.

### Deadlines

A completion notice comes only when a run ends: a run that hangs (a command waiting on its stdin, an agent
stuck in a loop) sends none, and waiting on the notice alone waits forever. So every agent and command the
orchestrator launches in the background gets a **deadline** when it is launched:

- **How long**: the station's deadline ([references/model-tiers.md](references/model-tiers.md)), or three
  times a duration measured on earlier runs of the same command (a commit hook, a gate, a bench: a hook that
  took 6 minutes gets 18). Write it in the run log.
- **Armed at launch**: arm the check in the same turn as the launch, with whatever the host has that wakes
  you - a scheduled check or a wake-up at the deadline, or a monitor on the run's log - so you are woken even
  if no notice comes. A host with none polls at the deadline.
- **At the deadline, look at the run itself**: its process tree (`pgrep -P <pid>`, `ps -o pid,stat,time,command`:
  is its CPU time growing?), the agent's last activity or the log's last line and its time, and a list of the
  machine's live runs, each with its state, once the cli has one.
- **Kill on what you see, never on the clock.** No new output and no CPU time gained by the tree since the
  last look: it is stuck - tell the user what you saw (the tree, the last line, since when) and stop or
  restart it. Still gaining CPU time or writing output: set one more deadline. Past that second deadline it
  is **over budget** (for a measured command 2 x 3 = 6x its duration, the point where the cli's coming budgets
  fail a run): report it to the user and go on watching; kill it only on silence.
  Under `dialecte handover run`, `gate` and `tdd`, the runner's own stall watchdog does the kill; your
  deadline is the backstop that notices a runner that did not.

## Per host

The stations, the checks and the landing are the same everywhere: they run through the `dialecte` cli and the git
hooks. The session starts with `npx --no-install @dialecte/cli doctor --brief` (the project's `AGENTS.md` says
so): nothing printed means the skills are in sync, else fix each line first. Each station is spawned as
references/stations.md defines it; a deadline is armed at launch with what the host has, else polled at. How a
given host starts a session, spawns an agent, loads a skill and wakes you: [references/hosts.md](references/hosts.md).

## Never

- Skip a station or a check the walk asks (the red from the test writer included), or run a round past the cap:
  only a person signs a skipped test review or review (`lot station <id> skip`) or a round beyond the cap (`lot
  snapshot --beyond-cap --by`).
- Let the implementer edit a test after its red, or prove a red by breaking the code afterwards.
- Name a model in a brief or a skill (name the tier), or down-tier a correctness review to save tokens.
- Commit, push, stage, or merge - in a hand-over repository. In a CI-first one, commit only on the lot's branch in
  its worktree, through the hook, and push only through `lot land <id>`; never queue, `lot approve`, mark a
  pull request ready or merge ([references/ci-first.md](references/ci-first.md)).
- `git stash` (one stash is shared by every worktree and session) and any git command that writes the index
  (`git add`, `git rm`, `git reset`, `git restore`, `git checkout --`; the exceptions: in a CI-first repository the
  `git add` of the lot's own files right before its landing commit and the rebase of its branch after a landing
  conflict, [references/ci-first.md](references/ci-first.md)). To compare with the base, read it with
  `git show <base>:<file>` or run it in a throwaway worktree; your own tree stays as it is.
- Edit, move or remove any file under a repository's `.git` folder by hand - a lock, a config, a receipt, a
  worktree's folder, a lot folder's record - even one your own run left, even when a refusal says "delete it and
  its lock". A stuck lock or a broken config stops that step: read it (`ls`, `cat`), then hand it to the
  orchestrator - its path, what you believe wrote it, the refused command; the orchestrator (or an agent playing
  every station) takes it to the user. The same for the hand-over script a lock names. Every station, every agent.
- Start a multi-agent workflow (a host tool that fans out many agents from one script) without the user's
  explicit opt-in: each sub-agent has its own spawn, several at once when they are independent, eval runs
  included.
- `rm`, `mv` or `xargs` on a variable path: leave temporary files in the hand-over folder or the scratchpad.
- Wait on a background run with no deadline, or on its completion notice alone.
- Hand over a hand-written commit or merge script.
- Write a real person's name or handle in any file, test values included: neutral names (`person-a`,
  `person-b`).
- Implement two lots in one station "because they are small".
- Reach for `any`, `@ts-ignore` or a skipped test to get green.
- Let an output live only in the chat.
