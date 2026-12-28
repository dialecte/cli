<!-- dialecte-skills workspace -->

# Landing a lot in a CI-first repository

## Which flow lands the lot

Decide it once, before the lot starts, from the repository itself:

- **CI-first**: main takes changes only through the merge queue. Its `.github/workflows/ci.yml` runs on
  `merge_group` and has a `ci-ok` job: CI checks every push of a pull request and runs the whole suite in the queue,
  on top of main. Today the cli and core. A lot there lands as this page says.
- **Hand-over**: every other repository (a dialecte, create, an app's own lot) until its CI moves. A lot there ends
  at the hand-over a person runs (the skill's Landing, and `dialecte-contributing` references/landing-changes.md
  in a dialecte package).

The walk follows the repository: in a CI-first one `lot status <id>` names `lot land <id>` once the lot is ready to
land, and the cli refuses `handover write` and `handover run` there, naming `lot land`.

**Why it differs.** In a hand-over repository nobody but the person commits, so the agent prepares lots and a
script commits them under the hook. In a CI-first repository the merge queue is the person's last net: it tests the
tree on top of main before anything reaches it. The agent commits on its own lot branch, opens a draft pull
request, and the person's go queues it. A hand-over there is wasted work and a second, stale path to main.

## What each verb does here

Run the repository's pinned cli, `npx dialecte <verb>` from the package root: the same version its commit hook and
CI call. Never `@latest` or another checkout's cli. The one exception is the cli's own repository, where the cli that judges a lot is the main checkout's build (`dialecte-contributing`, references/lot-in-a-package.md). The order is the walk's: run what `lot status <id>` names next.

- **`lot start <brief.json>`**, with `--dry-run` first, then without: the worktree is made on the lot branch. An
  overlap with another open lot is refused: narrow the scope first - edit your brief's scope down to the files the
  lot touches before it starts, or ask the other lot's owner to run, from the main checkout,
  `lot scope <id> --drop <path> --add <file> --by <who> --reason <text>`. A person or the orchestrator signs an
  `--add`, never the session of a lot. `--overlap-ok --by <who> --reason <text>` only with the orchestrator's go,
  never on your own. A lot that builds on another open lot's unmerged branch starts stacked:
  `lot start <brief.json> --on <lot>`.
- **`tdd red`, then `tdd green`**: the stations as the skill says, the test writer's red, then the implementer's
  green. A claim (an implementer's or a fixer's) is checked by a whole `npx dialecte tdd green`, naming no file or
  case: in a package that declares `dialecte.gate.hook` (the cli today) it first runs that list's steps that count
  no tests (`lot status` names them on its `local tests:` line), as the commit hook will. No `gate --fast`, no `gate --full`, no
  `contrib`, no whole suite and no rehearsal locally: CI runs the suite on the pushed tree. A repository with a
  `changes/` folder needs the lot's changelog fragment (`changes/<feature>.md`) or a `changes/<feature>.none.md`
  note with the reason, in the lot.
- **`lot exempt <reason>`** lets the gate's `tdd` step pass for a lot that changes no behaviour. It ends no station
  of the walk: a lot started with `lot start` still walks a test writer and a `tdd red` per brief step, and `lot
  land` refuses a walk that still asks one, so such a lot carries a guard test.
- **The review**: the review rounds and the findings ledger as the skill says (`lot finding`, `lot decide`,
  `lot snapshot`); after the last edit the walk asks the independent review, and only then `lot land`.
- **The commit**, on the lot branch, in the lot's worktree, with the message the brief's `lots` give. The commit
  hook runs, never `--no-verify`. What it runs is the package's: one that declares `dialecte.gate.hook` (the cli
  today) checks the lot's tdd receipts, then its declared steps; one that does not (core today) runs its own hook
  script, `dialecte gate --hook` among it, which runs the full gate's steps - a commit there takes the suite's
  time, so run it in the background with a deadline. A hook that refuses is a finding: fix the cause, commit again.
- **`lot land <id>`** always opens a draft and never queues. It rebases onto `origin/<base>` when main moved,
  pushes with a lease, opens (or updates) the draft pull request with its title and body rendered from the lot's
  records, and records it in `landing.json`. Never make a merge-of-main commit yourself: `lot land` rebases.
  - **A rebase conflict** is named and undone, nothing pushed. Rebase the lot branch yourself in its worktree:
    `git fetch origin`, `git rebase origin/<base>`, resolve the named files, `git add` them, `git rebase --continue`
    (the one place a CI-first lot writes the index besides its commit), then land again. A conflict whose right
    resolution is not obvious goes to the orchestrator, with the files and both sides, before you resolve it.
  - **A stale green after a rebase**: a hook that checks tdd receipts measures from the new merge-base with main.
    When it refuses, run the `tdd green` command its refusal prints (it names that base) with `npx`, then repeat
    what it refused: the commit, or `git rebase --continue` in the middle of a rebase (never `git commit` there). In
    a package whose hook runs the suite, run it in the background with a deadline, as for the commit.
- **The report** of the pull request to the orchestrator: its number, its head, the checks as CI reports them. Then
  stop.

The person reviews the draft and gives the go. Queueing is theirs: `lot approve <id> --by <the person>`, which reads
the `ci-ok` check green at the exact head, marks the draft ready and queues it, run by them or by the orchestrator
on their go (the cli accepts `--by orchestrator` for the cli's own lots only). The lot agent never runs `lot
approve`, `gh pr ready` or `gh pr merge`: `lot land` never queues; only `lot approve`, by a person, does.

## Useful verbs on the way

- `npx dialecte lot forecast [<id>]`: the conflict forecast of the lot's work against main (as last fetched) and
  every other open lot, without a checkout. Run it before landing and when another lot lands in the same area.
- `npx dialecte lot describe <id> --print`: the pull request text the records render, before or after the landing.
- `npx dialecte lot review <id> --no-open`: the private half of the review (state, records, findings, what
  `lot approve` would refuse); `lot review <id> --comments --round <n>` brings the pull request's line comments back as
  findings of round `<n>`.
- `npx dialecte plan mark <plan.md> <id> superseded --by <who> --reason <text> [--replaced-by <id>]`: a plan entry
  another one replaced.
- `npx dialecte lot close <id>` once the pull request merged.

## Never, in a CI-first repository

- `handover write`, `handover run` or `--rehearse`, a `lots.json` or a hand-written commit script.
- A merge-of-main commit, a push outside `lot land`, a commit outside the lot's worktree and branch.
- `--no-verify`, `lot approve` (a person's step: `lot land` never queues), `gh pr ready`, `gh pr merge`.
