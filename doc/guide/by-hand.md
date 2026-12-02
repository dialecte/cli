# By hand

The cli works outside a lot too. This page says how, and which checks run only inside a lot today.

Checked at main `009a4e99`, after 0.13.0.

## The flow outside a lot

1. `worktree add <repository> <branch>` makes a worktree per branch ([worktree](../commands/worktree.md)).
2. `tdd red` and `tdd green` run in it. The ledger lives in the worktree's git folder, never in the tree. tdd
   measures from the branch's fork point off the base branch ([tdd](../commands/tdd.md)).
3. `gate --fast` and `gate --full` run the package's checks ([gate](../commands/gate.md)). A bare `dialecte rules`
   judges the base-aware rules since the base-branch merge-base ([rules](../commands/rules.md)).
4. `handover write` refuses a changed file in no commit group or in two. `handover run` refuses a folder that is no
   lot, unless a person signs `--not-a-lot --by <who> --reason <text>`, which is recorded
   ([handover](../commands/handover.md)).
5. In a contributor package, run `dialecte contrib` first: `handover run` refuses without a green contrib record of
   the tree ([contrib](../commands/contrib.md)).

## What differs

### Only inside a lot

- The scope: a lot declares its scope at its start. The commit hook holds the commits of its branch to it, and
  `lot land` refuses work outside it. By hand nothing holds a change to a scope declared up front: the hand-over
  only checks that each changed file sits in one commit group ([lot](../commands/lot.md)).
- The design gate: a lot that needs a design cannot run `tdd red`, commit production code, land or be approved
  until a reviewed design is approved or the design is waived with a recorded reason. By hand there is no design
  gate ([lot](../commands/lot.md)).
- The base-aware rules in a scoped gate step: in a lot they judge since the lot base. By hand they judge since the
  gate's base, else the merge-base with the base branch; with no base found the step fails and names the fix
  ([rules](../commands/rules.md)).
- Stacked work: a lot started on another lot is measured from its parent's line. By hand a branch cut from another
  branch is measured from its fork point off the base branch, so it carries that branch's cases
  ([tdd](../commands/tdd.md)).
- The review rounds: by hand they live in the hand-over folder. The card reads BLOCKED while no independent review
  follows the last round or a blocking or should-fix finding is open, but `handover run` does not refuse on it. Of the
  review, it refuses a change made after the last round's snapshot that no `lot verify` covers, and a file that
  differs from the snapshot the hand-over recorded until `handover write --rehash`
  ([handover](../commands/handover.md)).
  In a lot, `lot approve` refuses while a finding other than a nit is open ([lot](../commands/lot.md)).
- A failing test on record: a lot cannot land or be approved while its tests record holds one. By hand there is no
  tests record: the card marks the failed gate line and `handover run` has no guard for it. A commit hook that runs
  the tests still stops a test that fails again ([lot](../commands/lot.md)).

### The same in a lot or not

These are being fixed, until the gate records tell the whole story.

- `gate --fast`'s tdd step judges only the uncommitted work since HEAD, while its note and its command page say
  "since the base"; `gate --full`'s tdd step judges the branch ([gate](../commands/gate.md)).
- The commit hook's tdd step is not recorded.
- A failed build, check or skills step keeps only its count or exit code, while test steps keep their failing
  cases.

### Planned

These hold in a lot too.

- Evidence behind `lot accept` and `lot revised`, which today are a declaration with a reason
  ([lot](../commands/lot.md)).
- Rollback reds refused, not only flagged ([tdd](../commands/tdd.md)).
