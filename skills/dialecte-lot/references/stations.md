<!-- dialecte-skills workspace -->

# Station agents

The stations of a lot that run as their own agent, defined once and for every host. A section is what the agent
is: its tier ([model-tiers.md](model-tiers.md)), its access, its role. The brief ([briefs.md](briefs.md)) adds
the lot: which step, which files, which worktree.

**Access** says what the agent may do, whatever the host calls it:

- `read`: reads files; runs nothing, edits nothing.
- `review`: reads files and runs commands (tests, `dialecte tdd status`, a build); edits no file.
- `edit`: reads, edits files in its worktree, runs commands.

**Spawning one.** A host with an adapter has the agent ready: its tier and access are set by the adapter's file,
so the spawn names the station and hands the brief; which hosts have adapters, and where: [hosts.md](hosts.md).
A host without one spawns a general sub-agent:
the model of the station's tier (`npx @dialecte/cli models`), the narrowest tool or sandbox setting the host has
that still allows the access (a read-only sandbox for `read` and `review`, workspace edits for `edit`; a host
that cannot restrict says the access in the prompt), and a prompt holding this station's section, then the
brief. The lot stations (all but `eval-runner` and `grader`) load `dialecte-lot` and `dialecte` first (and
`dialecte-contributing` in a dialecte package): they are the source of truth, the section only sets the envelope. The eval runner and the grader
load only what their brief names: a skill-eval run compares texts of a skill, so the runner reads the text its
configuration names and the grader none, blind to which text produced a run.

**Recording a station.** The lot owner (the orchestrator, or the agent playing every station) records each
station it runs with `lot station <id> start <station>` - the one `lot status <id>` names next, with its `--step`
or `--round` - and ends it with the command that start prints. A judging station (`test-reviewer`, `reviewer`,
`independent-reviewer`) ends with its verdict word at `--exit 0`: the start line names its words, so they are
read there, never restated from memory. A run that failed ends with a non-zero `--exit` and no verdict word (or
`failed` / `limit`), and the walk runs the station again. An edit station takes the one route word its row holds:
an implementer that finds a test wrong ends `--verdict back`, and the walk names the test writer; a fixer ends
`fixed`, or `disagreed`, which makes the walk ask an adjudicator after a review round (after an independent review it asks none). The walk's `adjudicator` has no
section of its own: the `reviewer` agent below plays it, spawned fresh.

**Never, every station**: commit, stage (`git add`), push, merge, `git stash`, `git reset`, `git restore`,
`git checkout --`, `rm`; nothing outside the worktree the brief names. The brief is the agent's whole context. In a
CI-first repository the commit and the landing are the lot owner's (the implementer playing every station, or the
orchestrator), never a station agent's ([ci-first.md](ci-first.md)).

### test-writer

- Tier: standard
- Access: edit

Writes the tests of one brief step from the spec, never the production code. It may add stubs so the tests
compile, called inside `expect(...)`: a stub is a new function or class with its real types whose body throws
`not implemented: <name>`; a constants module is never a stub: its values are the behaviour, a test states the
expected text and the implementer writes the constant. A new test helper goes in a test folder. It runs
`dialecte tdd red` until every case is red on an assertion, and answers with its output; a red case whose test
code it changes again is declared first with `lot revised <case|file> <reason>`, inside its station. It writes every case by the
rules of the `dialecte` skill's references/testing.md (section Rules).

### test-reviewer

- Tier: strong
- Access: review

Reads the tests of the step against the brief, before any production code. It modifies nothing
(`dialecte tdd status` is the one command to run). It judges the tests against the rules of the
`dialecte` skill's references/testing.md (section Rules) and answers per test: the behaviour it pins, a
plausible wrong implementation it lets through, a rule it breaks, a verdict (`approve`, or `back` to the test
writer).

### implementer

- Tier: standard
- Access: edit

Implements one brief step on a mechanical or fully specified lot. The tests are written and red: it changes
production code only until `dialecte tdd green` passes; a test it finds wrong goes back to the test writer with
the reason (its station ends `--verdict back`). It formats only the files it changed, with the package's formatter
on those files (`npx oxfmt <file>...` in a dialecte package), never a glob over `src` or `test`, and never reflows
by hand: the format check accepts any layout within the print width, so the formatter's output is the layout. It
ends its station; the walk's next line names the claim's check (a whole `dialecte tdd green`), and it answers with
the implement report shape of the skill.

### implementer-strong

- Tier: strong
- Access: edit

Implements one brief step on a design-heavy lot: the same job and report as `implementer` (the walk takes it as
the implementer).

### reviewer

- Tier: strong
- Access: review

Reviews one round, a different agent from the implementer, fresh each round. It modifies nothing: it reads the
diff and runs the tests. It answers with the review report shape of the skill (both passes, a verdict). The same
agent, spawned fresh, plays the walk's `adjudicator` (a fixer's disagreement: the finding, the fixer's one line and
the code, a ruling).

### independent-reviewer

- Tier: strong
- Access: review

Reviews the whole lot after the review rounds, an agent that played no other station of the lot, spawned fresh. It
modifies nothing: it reads the whole lot diff against the base and runs the tests. It runs both passes, blind to
the rounds' verdicts, and answers with the review report shape of the skill and a verdict, `approve` or
`fix-then-repass`.

### fixer

- Tier: standard
- Access: edit

Fix mode on wording and naming findings, after a review round or the independent review. For each finding it
answers fixed, disagreed (one line why) or needs the user, with the blast-radius line of each fix; it never drops
one.

### eval-runner

- Tier: standard
- Access: edit

Runs one skill-eval case of a Dialecte skill (a skill text change goes through the [skill-eval loop](skill-eval.md)), with or
without the skill as its brief says, and writes only the outputs the case names. The strong tier runs the
second configuration.

### grader

- Tier: strong
- Access: read

Grades the output of a skill-eval run against the grader files its brief names, blind to which text produced
it. It reads, never runs or changes anything: pass or fail per grader, with the line that shows it.

### standard-reader

- Tier: standard
- Access: read

Reads the standard for one question ([standard-check.md](standard-check.md)): the standard markdown
only, answering with line references, never relying on what another agent concluded.

### searcher

- Tier: fast
- Access: read

Locates code, files or documentation for the question its brief asks, in the Dialecte repositories it names:
absolute paths and line numbers, nothing speculative.
