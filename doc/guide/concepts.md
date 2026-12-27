# Concepts

The command pages assume a few words. This page says what each one means and links the page that holds the
details.

## Receipts

A receipt is the cli's record that a test came before its code. `tdd red` runs every case of the changed test files:
each new or changed case must fail on an assertion, or on a stub that says it is not implemented yet. A case that
passes is refused, since it proves nothing yet. The files without a refusal are frozen. `tdd green` then records a
green receipt for a case whose test code is as its red froze it, once the production code changed and the case
passes. The receipts live in the worktree's git folder, never in the tree.

A lot that rebuilds a canceled lot carries that lot's reds, for a case whose test and production slice are
byte-identical now: the red is flagged carried and its green runs again. The [tdd page](../commands/tdd.md) has
every refusal and flag.

## Gates

The gate runs the package's Definition of Done with the real counts. `gate --fast`, the default, runs the quick
steps and the tests of the change; `gate --full` adds the build and the whole suite. `gate --hook` runs in a commit
hook: on a commit of a lot's branch it first holds the commit to the lot's scope and design. Then, when the package
declares its hook steps (a package whose suite CI runs on every push), it checks the lot's receipts and runs those
steps, with no whole test suite; without a declaration it runs every step of `gate --full`, the suite included.

A step marked scoped judges only the change since the gate base, such as the `rules` step that ends the default
lists. A green record of the same tree, install and steps answers a later run of the gate instead of running the
steps again. What the gate records keep and miss today is listed on the by-hand page, under
[the same in a lot or not](by-hand.md#the-same-in-a-lot-or-not). The [gate page](../commands/gate.md) has the steps
and their records.

## Scope and places

A lot declares its scope, the paths it may change, in its brief. `lot start` publishes the lot folder in the lot
store, under the repository's git folder, and makes the lot's numbered worktree at the base commit. The lot store
keeps the brief, the records and the review rounds; the worktree holds the code.

Each verb runs from its place. `tdd red` runs in the lot's own worktree. A design is approved from the main
checkout, never from the lot's worktree. `lot snapshot` and `lot verify` run from anywhere. The
[lot page](../commands/lot.md) names the place of each verb.

## The review gate

A review round is a snapshot of the lot's worktree, taken with `lot snapshot`. The reviewer's findings go in the
lot's findings ledger, each with its severity (blocking, should-fix or nit), and `lot decide` records how each one
closes. The number of rounds is capped by the lot's effort and risk class; a round beyond the cap needs a signed
go-ahead with a reason. A change made after the last snapshot needs a `lot verify` before the hand-over runs.

`lot approve` is the step that queues a lot: it refuses while a finding other than a nit is open, among its other
reasons. The [lot page](../commands/lot.md) has the ledger, the snapshot and the approval.

## Renewals and cost

A lot keeps its state in records, not in a session. `lot status` prints the lot's state and the exact next command,
and `lot report` reads the lot's stations, tokens, money and time from its records; a number nobody reported reads
unknown, never 0. So a new session can take a lot over from its records.

The tiers are named fast, standard, strong and frontier. [`dialecte models`](../commands/models.md) says which
model a tier means for the project's vendor.

Renewing a lot session at a step boundary is planned; it is not a cli verb yet.

## The base branch

Every command that reads the base branch finds it the same way, the first rule that answers winning:

1. `dialecte.baseBranch` when set. A value naming no branch, local or on origin, is refused, never replaced by
   another.
2. The branch `origin/HEAD` names.
3. `main`.
4. `master`.
5. Nothing found: refused with the fix, which is to name the branch as `dialecte.baseBranch` in package.json.

Each rule reads the branch where it is newest: the local branch or origin's, whichever is ahead of the other, and
origin's when they diverged. The remote is the truth: the host's queue lands the work, so a local base branch goes
stale. A lot's own branch is always read locally.

The base branch is read this way by the gate's base ([gate](../commands/gate.md)), by [tdd](../commands/tdd.md),
by `worktree add` ([worktree](../commands/worktree.md)), and by `lot close` and `lot prune`
([lot](../commands/lot.md)), which bring it up to origin's first.
