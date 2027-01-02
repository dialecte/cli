# The lot engine

A lot is one change, from its brief to its merge. Each step below says what happens, who acts and what the cli
refuses there.

## Brief and start

The lot starts from a brief: its summary, its steps and its scope, the paths it may change. `lot start` checks the
brief and refuses it with every fault at once. It publishes the lot folder in the lot store and makes the lot's
worktree at the base commit. A scope that meets another open lot goes ahead when the conflict forecast of that
lot's work reads clean; a shared lock file, or a forecast that cannot run, is refused ([lot](../commands/lot.md)).

## Design gate

A lot needs a design when its scope reaches the package's shared areas or is broader than one, or when it carries
out a plan entry of kind lot. The design is recorded with `lot design --from`, and a reviewer saves a review whose
verdict is READY for that design's hash. The approval is given from the main checkout; a signed waiver with a reason
lets a lot go on without one.

While a required design is missing, not approved or stale, `tdd red` in the lot's worktree, the commit hook's design
step, `lot land` and `lot approve` refuse ([lot](../commands/lot.md)).

## Tests first

An agent at the test station writes the step's tests from the spec, then runs `tdd red`. It refuses a new or
changed case that passes, since it proves nothing yet, and a case that fails for a reason other than an assertion,
such as a missing export or a syntax error. The tests are frozen after their red ([tdd](../commands/tdd.md)).

## Implementation

An agent at the implementer station changes production code until `tdd green` passes. Green records a receipt for
each case whose test code is as its red froze it and whose production changed since. The commit hook's scope step
holds every commit of the lot's branch to its scope ([tdd](../commands/tdd.md), [gate](../commands/gate.md)).

## Review rounds

A reviewer reads a snapshot of the lot's worktree, taken with `lot snapshot`, and records findings with a severity.
`lot decide` records how each finding closes, and the number of rounds is capped by the lot's effort and risk class:
`lot snapshot` refuses a round beyond the cap unless a go-ahead is signed with a reason
([lot](../commands/lot.md)).

## Landing

`lot land` rebases the lot onto the base branch, forecasts it against the base branch, pushes it and opens its change request
as a draft. It never queues it. Before anything is pushed it refuses committed work outside the lot's scope, a
failing test on record, a design gate not met, and a lot that changes the package's version without naming it in
its title. A change request queued at a head nobody approved is taken back out of the queue before the push
([lot](../commands/lot.md)).

## Approval

Approval is a person's step; for the cli's own lots, the orchestrator may sign it.
`lot approve` queues the change request for one head. It refuses while the checks on that head are not green, a
finding other than a nit is open, the tests record holds a failing test, the design gate is not met, or a lot that
changes the version does not name it in its title. The merge queue runs the full suite on top of main and lands the
change, and `lot close` settles the lot ([lot](../commands/lot.md)).

## Why refusals

The steps above are refusals, so they hold whichever agent drives the lot. So does this rule of `tdd`:

- a red or a green taken while production code is put back is written flagged `rollback` and never counted: the run
  exits 1, the case reads as if the receipt were not there, and the gate's tdd step fails until a receipt taken at
  production not moved back proves it. Such a receipt alone does not fail a red run when each such case keeps an earlier red
  that still counts ([tdd](../commands/tdd.md)).

For a next fix case, run its test on the previous round's snapshot (`dialecte lot delta --worktree`) before its red is
taken.

Some rules only warn:

- the base-aware rules of `rules` ([rules](../commands/rules.md));
- the conflict forecast a gate prints in a lot's worktree ([gate](../commands/gate.md)).

Some steps a lot still only records:

- the reviewer's independence and the model tier a station was served are recorded, not yet refused;
- `lot accept` and `lot revised` are recorded with a reason, and no evidence is checked yet;
- the stations' role rule is taught by the skills; the cli holds it only where tests freeze after their red and
  where the commit hook's scope step holds the lot's paths.
