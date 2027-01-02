# dialecte tdd

<!-- dialecte-reference: generated from the command map by npm run doc:generate; edit the map, not this block -->

Receipts that each new test failed on an assertion before the code, then passed untouched

```text
tdd - Receipts that each new test failed on an assertion before the code, then passed untouched

  dialecte tdd red [<test file>]... [--base <ref>] [--json]
  dialecte tdd green [<test file> | <test file>::<case name>]... [--base <ref>]
  dialecte tdd status [--base <ref>] [--json] [--flags] | tdd status --legend
  dialecte tdd log [<run>] [--json]

  floor - the cli floor of lot (see lot's help) guards tdd too, read before any live output opens: a
          cli older than the package's floor runs nothing (exit 2, the refusal and its fix on
          standard error; --json { schema, error, next: null }); results print on standard output
          when they exit 0, on standard error otherwise, after the progress already written
  self-judge - a worktree never judges its own repository, read after the cli floor: a cli started
               from a linked worktree of the cli repository runs nothing when a folder it reads is
               in a work tree of that same repository (exit 2, naming the worktree, the path it was
               started by and the main checkout's build to run, node <main>/dist/cli.js tdd …, on
               standard error; --json { schema, error, next: null }); an installed cli, the main
               checkout's sources or build, and a cli acting in another repository run; a linked
               worktree whose main checkout git cannot read runs nothing
  stale-build - a stale build judges nothing, read after the self-judge guard: a built cli in a git
                checkout of the cli whose stamped commit does not hold the checkout's build sources
                as HEAD does, or that git does not hold, runs nothing, whatever repository it acts
                on (exit 2, naming the built commit and HEAD; --json { schema, error, next: null });
                a rebuild may be running after a merge, so run the command again; if still refused,
                npm run build in the checkout, and while that build fails run the checkout's own
                sources, node <checkout>/src/cli.ts tdd …; an installed cli and a run from the
                sources are never stale
  run-lock - red and green hold the lot's run lock (run.lock in the lot's folder; a worktree of no
             lot: its git folder) from the start of the run to its end, taken after the self-judge
             refusal and before anything is read; a second red or green, gate mode, lot snapshot or
             lot land on the same lot is refused at once, nothing run or written: <lot> is busy:
             process <pid> (started <time>) is running a record verb on it; wait for it or stop it
             (kill <pid>), then run this again (exit 1; --json { schema, error, next: null }); a
             person line and lot status take no run lock and never wait for a run; the lock of a
             killed run is set aside by the next verb; a lock held by a live process whose start
             time cannot be confirmed (none recorded) is refused with <lot> is busy: process <pid>
             holds its run lock and its start time is not recorded: if process <pid> is not running
             this cli, remove <lock> (exit 1; never a kill)
  tree-moved - red and green read the state of the tree when they start and again just before the
               ledger write: a tree that moved meanwhile (a file edited while the tests ran) writes
               nothing, folds nothing into tests.json and exits 1 with the tree moved during the
               run: <verb> judged <state>, the tree is <state>; nothing was recorded; run it again;
               the step's end event carries the outcome tree moved; a tree that moves during green's
               second collect leaves tests.json as it was, with the not-written line; a tree whose
               state cannot be read at that second look (a git failure) refuses the same way without
               the tree-moved outcome: <verb>: the tree could not be read before the write
               (<reason>); nothing was recorded; run it again (exit 1; --json { schema, error, next:
               null }), and the step ends with exit 1; a skills sync manifest that cannot be parsed
               fails the same way each time, so its line reads <verb>: the tree could not be read
               before the write (<reason>); nothing was recorded; repair the setting it was read
               from, then run it again; a run whose start state could not be read compares nothing,
               and records as before
  red - every case of the changed test files must fail on an assertion (or a stub's 'not
        implemented' inside an asserting expect); a passing new case, a missing export, a type or
        syntax error, a timeout, a .only is refused; the files without a refusal are frozen, and a
        file with a refused case and no red case is recorded open (its refused cases named; green,
        status and the gate read it open until a red freezes it); a red case whose own test call is
        unchanged and whose test file or imported test code changed since its red (or a later red
        run froze such a change), with no green: with a revised file or glob entry naming its file
        or a changed file, it runs once on the lot base with the run's other base cases (red there:
        a red flagged red on base; else refused); without one, refused naming the changed files; a
        base that cannot load the test file for a module the lot adds, or whose production lacks a
        name the lot adds and the test reads, cannot judge the case: an exact lot revised entry
        records it revised, with no entry it is refused as the base cannot judge it (a case the base
        cannot run is not accept evidence); the case line is followed by a line naming the file, the
        names and the file the lot adds; a name is an export or a key of an exported object, also in
        a file whose change is not additive. Only a constants or types file is held back that way; a
        case failing by assertion that itself reads a new export of such a file is refused: write
        the value in the test; refused (exit 2, nothing run, no receipt) while a merge, a squash
        merge or a rebase is in progress in the worktree: finish it and commit it first (a squash
        merge: undo it, merge without --squash)
  green - a case whose red a sibling's freeze outdated (its red no longer proves its test code: its
          test code changed since) is refused, not finished: in a test-writer station (lot station
          <lot> start test-writer --step <n>) declare it with lot revised <case> <reason>, then run
          tdd red
  green - runs every case of the changed test files and of the test files moved with their bytes;
          each case it runs must pass whatever its proof, else refused (a refused receipt, exit 1);
          a case with a red receipt, its test code as frozen, production changed since its red,
          records a green receipt; a case proven without a red (unchanged, accepted, revised, the
          base's case of a moved file) records its proof again when its last run is not at this
          production and its test file now; a case proven without a red that the run did not run (a
          moved file's skipIf skipped only at this run, a node:test todo reported pending) passes
          and is recorded again the same way, its line ending skipped at this run; a case skipped as
          written is not judged; a case with a red receipt that the run gave no verdict in its
          project (its file failed to load there, it was skipped, or its project does not run the
          file) is refused at every green that runs its file, naming the case and the project (exit
          1, no receipt; status and the gate print the same refused line); a case with a red receipt
          whose file left the change (deleted, restored to the base's text, renamed with no lot
          moved entry, or no longer matched by the package's test globs) is refused left-change at
          every green, also when no test file is new or changed (status and the gate print the same
          refused line, the routes named: restore the file, lot moved then tdd red, or lot gone);
          the red of a case that left its file or the change, earned by a wrong test form, is
          retired by a person with lot gone <case> <reason> --by <person> --lot <lot>: green no
          longer owes it, and a case put back under that name starts without its earlier receipts; a
          case with no receipt whose file holds a counted red under a cut title of it (a title
          vitest cut with an ellipsis, quotes folded on both names) is refused with one line per cut
          and whole pair, giving the route lot moved <cut> <whole> "<reason>", then tdd red, then
          tdd green; refused (exit 2, nothing run, no receipt) while a merge, a squash merge or a
          rebase is in progress in the worktree: finish it and commit it first (a squash merge: undo
          it, merge without --squash); an untargeted green at a lot base that moved since the lot's
          cut also runs the test files the base changed since then (not those the lot changed): a
          case that fails here and passes on the plain base is refused with the route (in a
          test-writer station: edit it, lot revised <file>::<case>, tdd red, which records it
          revised, tdd green), a case that fails on the base too is named arrived and not counted,
          one the base cannot judge, a file that cannot load, a run that fails or a cut that cannot
          be read is refused; an arrived file that runs no case is named outside and not counted; a
          case the lot stops from running is not noticed yet; no receipt is written for an arrived
          case; the summary ends with the arrived counts
  parts - a green naming no test file or case, in a lot's own worktree whose package declares
          dialecte.gate.hook, first runs that list's steps that do not count tests (the green judges
          the tests itself), scoped to the base as the commit hook runs them: a failing step refuses
          the green (exit 1, the step's lines, no receipt) and a passing run is stored as the hook's
          own record, so the next commit reuses it; a green naming a file or a case, a package with
          no hook list and a worktree of no lot run none; a change with no test file still runs
          them, and a whole green whose steps pass then exits 0 with no case to judge. In the same
          worktree and package a red, whole or naming a file, first runs the step named `check` and
          the rules step, never the others: a failing one refuses the red, which then runs no test
          and records nothing. While no whole green proved the lot's last implementer or fixer, a
          failing step that names no file, or more than the test-writer's own files, is shown and
          the red goes on under one `!` line
  status - per case red, green, unchanged, missing receipt, test edited after red, flags; takes no
           test file or case (exit 2); a refused line for each red case the change gives no verdict
           (not-run, left-file, left-change, project-not-run); a moved source red retires only when
           the target holds its own red at its current call, or a revised receipt there and a red,
           since proven green, that tdd red recorded as answering that source's latest red
           (movedFrom, written while the moved entry stands: record the move before tdd red), or
           when the run judges it and it holds the source's call or is declared lot revised with no
           other proof at that call; an entry that retired through such a red or revision prints
           superseded <from> retired through <to> (the gate prints the same line)
  uncounted - a red, or a green run proving a case for the first time, taken while production is
              back at an earlier content (a file put back) is written flagged rollback and never
              counted: its line carries not counted (production rolled back), the summary says, the
              run exits 1 (that alone does not fail a red run when each such case keeps an earlier
              red that still counts), the rollback line names the files and the route follows; the
              case reads as if the receipt were not there (status, the gate, the hand-over card and
              the commit hook name it as skipped); a green of cases already green is not flagged
  paths - a test file or case named on red or green may be written from the package root, from the
          repository top or absolute: it is read as the package path, a leading ./ reads from the
          package root (the way out of ambiguous: a top-relative word whose first segment the
          package root also holds); a path outside the package, ambiguous, empty or the package
          itself is refused (exit 2, nothing run or recorded); a name matching no test file of the
          change is refused (exit 1, naming the word, its read form and the closest changed test
          files)
  targets - a case target is a whole case id (the package path, ::, the whole title, [project] when
            a project runs it), as every line prints it; no suffix names the case in every project,
            curly and straight quotes read alike; the targets are resolved against the cases the run
            reported before anything is recorded, and one that cannot be refuses the whole run (exit
            2, one line per target, nothing recorded): no such case id with the nearest ids, or with
            the cases only the runner ran (node, pytest), or naming a case the run skipped, or whose
            file could not be listed (its load error named), or whose file the run never named
  station - in a lot with a running edit station, tdd red and tdd green are refused before any run
            (exit 1, nothing recorded) while it holds, changed since its start, a file it may not
            write: a test-writer writes test code and, of production, only stubs (a new function,
            method or class whose body is `throw new Error('not implemented: <name>')`) and types;
            an implementer writes no test code; each file is named with its route; a check that
            cannot be settled leaves one ! line under the answer (none with --json), a read that
            fails refuses
  rollback - tdd red is refused whole (exit 1, one refused entry, no receipt nor freeze) when
             production is back at a state the lot left after a green, or when a case whose last
             receipt is green (or kept), taken at another production, now fails, run again alone
             (passing alone: a (flaky?) line, the run goes on); a case failing at the production of
             its last green or kept receipt is judged red, flagged red after green; a guard case
             taken at another production that its own run does not cover runs apart, in one runner
             call of its own, and production is read again after it: moved, the run is refused (run
             tdd red again); a guard case taken at this production that its own run does not cover
             is not run: the red that runs its file judges it; the refusal prints its route: for a
             whole state, tdd green of the cases already green, then tdd red; for a guard case, edit
             its call (lot revised) or put its test file back, tdd green, make the change again, tdd
             red, or a person lot gone
  production - each file by its bytes, a link by its target text (never followed); a folder git
               lists as one entry (a nested repository) refuses tdd red and green (exit 2, on
               standard error, nothing recorded); the untracked outputs of a skills sync its
               manifests list in the host folders are not production
  declaration - what a package declares (dialecte.tdd.production, dialecte.generatedDocs, the
                skills' api.json files, the file kinds of tsconfig.build.json) counts as it stands
                at the lot base: a lot's edit of it counts once merged; a base declaration that does
                not read gives way to the worktree's, with a line saying so; a worktree package.json
                or tsconfig.build.json that does not read refuses; --base names the commit only when
                the lot base cannot be resolved; a generated source file is production
  test-code - a test file, a file in a test or fixture folder, a snapshot, and a file
              tsconfig.build.json includes and leaves out by a name pattern (**/*.fixtures.ts, not a
              folder, an exact path or a bare extension); never a declared production folder nor the
              suite infrastructure; tdd green names the pattern when it refuses such a file changed
              since the red
  placement - tdd red is refused before any run (exit 1, nothing recorded) while the lot adds a
              source file outside a test folder that imports a test runner module or test code
              (directly or through another), none of its receipts holding it yet: it names each file
              and the module that makes it test code, and the move into a test folder; a declared
              production folder, a setup file and a file production code of the change imports
              (directly or through another) are not named
  drift - in a store lot's own worktree, tdd red is refused (exit 2, on standard error, nothing run
          or recorded) when production changed after the last edit station ended and no edit station
          is open: each file edited, added, deleted, put back to HEAD or committed since that end,
          in any package, judged by its own package (a package nested in test code is test code; one
          whose manifest cannot be read counts its files as production; a file a recorded generator
          run wrote is not named; git-ignored files and files under .dialecte/ are not seen); the
          way out is to undo each change in the worktree, no commit needed; at another lot base,
          with an end that recorded no lot base or no tree, or when a read fails or an events line
          cannot be read, the red is taken under one ! line (none with --json) saying that it was
          not checked, closed by the end of the next edit station that changes a file; an edit
          station that changed nothing is never the one compared with, so it closes nothing; outside
          a lot, and before the first end of an edit station that changed something, nothing is
          compared
  accept|revised - an entry of the lot file counts only with its lot store evidence (lot accept, lot
                   revised); one without is shown on its case's line and never counted
  base - the change is measured from the lot base: HEAD's fork point from the base branch (the newer
         of the local branch and origin's), or from an open stack parent's line; a stacked lot that
         merged the base branch is measured from the join of both lines (the base line says joined
         with), so the base's commits are not its own; HEAD only when no base branch is found; a
         green taken before a rebase still counts after it
  --base - measure from where HEAD left the ref given instead of the lot base; a base verdict
           (passes on the lot base, written after the code, passes on the base too) is recorded only
           when that merge-base is the lot base: elsewhere a case that passes proves nothing
  declarations - a gone or moved entry of the lot file naming a path the change leaves unchanged, or
                 one known nowhere (not at the base, not now, not in the receipts), is refused
                 before any run, naming its lot gone --remove or lot moved --remove; a test file
                 deleted on disk is a deleted file, never read; a test file git reports renamed is
                 read at the base at its old path (its untouched cases unchanged), a moved entry may
                 name that old path, a gone entry naming it is refused (a case removed in the rename
                 is gone at the new path), and a file-level moved entry on a pair tdd matches itself
                 is listed not needed, never unused
  carried - in a lot started with lot start --from <lot>, a passing case of the change nothing else
            proves (no receipt but refusals, no accept, revised or moved entry) carries the canceled
            lot's red when its test call, test file, the test code it depends on and the production
            slice of that lot's green are byte-identical now: a red flagged carried (that red's
            flags kept, carried from <lot>: its red of <time>), whose green runs again; else refused
            not carried from <lot>: <why>, or carried from <lot>, but it passes on the base
            production; a red a person retired (lot gone, lot voided) is not carried, whether it was
            retired in the canceled lot (not carried from <lot>: its red was retired by <who>) or in
            this one; carry.json or a copy of it unreadable or changed since the start refuses the
            whole red run (exit 2, nothing recorded)
  log - each red and green run of a lot's own worktree is kept, one file per run, in tdd-runs in the
        lot folder: its arguments, exit, duration, each runner call and its whole output (outside a
        lot and in a review throwaway nothing is written; a run that cannot be recorded answers the
        same, with one warning line); tdd log lists the runs, tdd log <run> prints one, --json gives
        the records; no verdict reads it
  --legend - the tdd terms of the hand-over card

e.g. dialecte tdd green
```

Verbs: `red`, `green`, `status`, `log`

Flags: `--base`, `--json`, `--flags`, `--legend`
<!-- /dialecte-reference -->

- `dialecte tdd red|green [<test file> | <test file>::<case name>]... [--base <ref>] [--json]` and `dialecte tdd status [--base <ref>] [--json]` make
  the order of the work visible: tests written from the spec before any code, red for a real reason, then
  made green by an implementation that did not touch them. The ledger lives in the worktree's git folder,
  never in the tree. Each test file runs under its own runner, inferred from the file (no setting): a Python
  file pytest's own discovery collects under pytest, a JS/TS test file importing `node:test` under `node --test`
  (even inside a vitest package), a file a vitest config holds under the package's own vitest (each project's run
  of a case is a case of its own), with snapshots never written
  (`--update=none`, CI): a snapshot test's snapshot is written by the test station before the red. One progress
  step per runner, in that order: vitest, `node --test`, pytest; a run that fails stops the later ones. A run is
  judged on its exit code too. It is a failed run, shown with why, when a signal ended it, when it ends with an exit
  other than 0 or 1 (5 for pytest), even beside a failed case, or when it ends with 1 and holds no failed case and no
  file it could not load (a globalSetup teardown that sets the exit code, a describe hook, an unhandled error, a type
  error). A green also refuses a run that ends with exit 1 and holds an error outside the cases, even beside a failed
  case. Nothing of a failed run is recorded but, by a green, a refusal of each closed case of the files it ran, a
  case the run's report shows as skipped left as it was (after a signal, only of those shown failed). pytest's exit 5
  (no case ran) is no failure. No coverage is measured (vitest and pytest-cov): a few files never reach a suite's
  threshold.
  - A named test file or case is written from the package root, from the repository top or absolute (a leading
    `./` reads from the package root); a name matching no test file of the change is refused. `status` takes
    no test file or case.
  - node --test: the cli's own reporter reads node's events. A case's name joins its describe titles with `>`;
    `tdd red <file>::<case>` runs it alone (`--test-name-pattern`). A failure inside a `node:assert` call
    (`assert.equal(...)`, `t.assert.equal(...)`, a named import from `node:assert/strict`) is inside an
    assertion; an import failure or a throwing `describe` refuses the file with its error; a node timeout is a
    timeout. The run passes no node flags of its own (a package needing `--import <loader>` is not covered). Node
    has no collect-only mode: the gate's tdd step runs a listed node test file in full.
  - pytest: a Python file is a test file when pytest's discovery would collect it, read from its pytest folder
    (the nearest `pytest.toml`, `pytest.ini`, `pyproject.toml` `[tool.pytest]` / `[tool.pytest.ini_options]`,
    `tox.ini [pytest]` or `setup.cfg [tool:pytest]`, else the package root): its `python_files`, `testpaths` and
    `norecursedirs` (pytest's defaults when not declared). It runs there with its interpreter (a `.venv` from that
    folder up to the repository root, else `uv run --frozen python` beside a `uv.lock`, else `python3`; on
    Windows `.venv\Scripts\python.exe`, else `python`), through a pytest plugin the cli ships; a file a conftest's
    `collect_ignore`, `collect_ignore_glob` or `pytest_ignore_collect` leaves out prints `outside  <file>  not a
    test file pytest collects (...)`, never refused nor frozen. A case's name joins its class and function with
    `>`, parameter ids kept (`TestRows > test_row[2]`). `NotImplementedError` is the stub; an `assert`
    statement or the body of `with pytest.raises(...)` / `pytest.warns(...)` is inside an assertion (a stub
    result asserted later is refused, as in TS); a `pytest.raises` / `pytest.warns` miss is an assertion; a case
    with a failed subtest (the `subtests` fixture, `self.subTest`) is failed, whatever its body then does, and is
    judged on its first failed subtest, and a subtest that passes never hides its case's failure (a subtest run by
    a conftest's own `tryfirst` phase wrapper is not seen);
    `ImportError: cannot import name ...` or a missing attribute of the package's own module is a missing
    export. A row added to a parametrize table is a change of that row only; the case's other decorators must
    stay as the base holds them, in order and count. The conftest files, the helpers a test or a conftest
    imports and the files a case opens are frozen on red, production never (the gate's collect-only listing
    sees no file a case opens only in its body; it judges by the receipts' frozen hashes). A run writes no
    `__pycache__` or `.pytest_cache`, xdist and pytest-cov are off for it, and a file a conftest ignores is
    not imported. A pytest case moved to another file is a new case. No pytest in the interpreter: the run fails
    naming the folder.
  - `red` given only `<file>::<case>` targets runs only those cases, whatever the runner.
  - A case target is a whole case id, the form every id prints in (the package path, `::`, the whole title, ` [project]`
    when a project runs it): what a line prints can be typed back. Without a suffix it names the case in every project
    that runs it; curly and straight quotes read alike (vitest and node: the name filter matches either; the pytest plugin
    matches names exactly, so a pytest target is typed with the quotes of its title). The printed label is read first, then
    the whole title when exactly one case has it, then a suffix as a project, so a title ending in a literal ` [x]` still
    runs. The targets are
    resolved against the cases the run reported, before any receipt, ledger line or freeze is written; a target that
    cannot be resolved refuses the whole run (exit 2, one line per target, nothing recorded):
    - `no such case id: <id>; the nearest: <ids>` for a vitest case the run does not hold (the whole id first, a cut id
      included), or `; <file> holds no case it can name` when its file holds none;
    - `no such case id: <id>; this runner reports only the cases it ran` for a node or pytest case, which the run lists
      only when it ran it, so no nearest id can be named;
    - `<id> names <ids>, which the run skipped (a name filter, a runtime skip condition or a skip mark)`; a case skipped
      as written keeps its handling, and `green` judges a runtime skip of a file moved with its bytes, so it is no refusal
      there;
    - `<file>: its cases cannot be listed (<load error>)` when the file is one of the run's but failed to load (the lot
      verbs instead fail with `lot <verb>: <count> test file(s) of the change list no case: <files>`, exit 1);
    - `<id>: the run never named its file` when the file is one of the run's but the run named none of it, with no load
      error (the config does not run it, say).
  - vitest projects: `red`, `green` and the collect behind `status`, the gate and the hook run each vitest test file
    in the projects the package's CI runs it in, read from the package itself, no setting: its own test workflow
    (`.github/workflows/_test.yml`, every step of every job, whatever its `if:`) and the npm scripts its steps reach
    (`npm run <script>`, `npm run-script`, `npm test` / `npm t`, with their `pre` and `post` scripts, the arguments
    after `--` joining the script's last command), down to the `vitest run --project <name>` / `--project=<name>`
    they run (`npx vitest`, `npm exec vitest`, `node_modules/.bin/vitest` and a bare `vitest` alike, leading
    `NAME=value` assignments read past). A run is split into commands on newlines, `&&`, `||`, `;` and `|`, outside
    quotes and `$(...)`. The names match the projects as vitest matches them (case-insensitive, `*` any text, a
    browser project's name keeping all its instances), against the projects the package's own vitest resolves from
    its config (asked once per command, on first use, bounded, no test run, no browser started; inside the vitest
    step, else as a `vitest projects` step of its own). `red` and `green` print `vitest projects: <names> (as
    <source> runs them)` first; `status`, the gate and the hook print no note (the case labels name the projects). A
    file a CI project holds runs there only; a file none holds still runs where its config holds it, said as `not in
    CI's projects: <file>`. Whenever CI cannot be read whole, every project runs, as before, and the command says
    why (`vitest projects: all (<reason>)`, when the config has more than one project): no test workflow, a workflow
    that does not parse or runs no vitest project, a vitest run naming no project, naming one through an expansion
    (`$VAR`, `${{ matrix.x }}`), filtering its files (`vitest run src/fast`) or passing `--config` / `-c`, `--root`
    / `-r` or `--dir`, `pnpm` or `yarn`, an npm command with `-w` / `--workspace` / `--prefix`, another
    `working-directory` (a step's, a job's or the workflow's `defaults`) or a `cd` elsewhere than `.`, a job calling
    a reusable workflow or a step a local `uses: ./...`, or a command of no known form (anything but `echo` and the
    other shell builtins, `node -e`, `npx playwright install`, and in a step `npm ci` / `npm install`), which may
    run vitest. A CI name the config does not declare fails the run: `tdd: CI runs vitest --project <name>
    (<source>), which this config does not declare`. A run in a copy of the base selects the same names; a name the
    base config lacks (a lot adding or renaming a project) fails that run with `the base config declares no vitest
    project <name>` (the base config is read once per command). Without a `node_modules/.bin/vitest` beside a vitest
    package (the `npx` fallback), every project runs, the projects are not read, and the module mock check below is
    skipped, said in a note.
  - Module mocks: a changed test file calling `vi.mock(...)` or `vi.doMock(...)` (on vitest's `vi`, under any local
    name) that a project sharing modules between files runs (`isolate: false` outside the vm pools, or a browser
    project with `browser.isolate: false`) proves nothing there: CI may load the module in the same worker before
    the file's mock. The project is a CI project holding the file, or, when every project runs or no CI project
    holds the file, any project holding it. `red` refuses the file before its run with `refused <file>  mocks a
    module (vi.mock, line <n>) in the <project> project, which shares modules between files: CI loads the module
    before the mock - test it without a module mock, or move the file to a project that isolates files`, and records
    no red. `green` runs it, then refuses every case of it with the reason `module mock` (before any other reason)
    and prints that line once. A file refused at red is never frozen: the gate's tdd step fails on it as test code
    changed outside `tdd red`.
  - `red` runs every case of the changed test files (or of the files named). A case that fails on an assertion
    (a snapshot mismatch, and a miss of `toBeOneOf`, `toSatisfy` or a matcher added with `expect.extend`,
    included), on a stub's error (a message starting with `not implemented`) or on an error existing code
    throws, inside an `expect(...)` a matcher completes, gets a red. A matcher that itself breaks, a screenshot
    matcher's miss, a snapshot matcher's miss unless it reports vitest's snapshot mismatch, and in a base run
    any miss of those matchers, are refused.
    Refused too, each with its reason: a passing case that is new or changed ("it ran green: this test proves
    nothing yet"); a passing case with a receipt whose own test call changed; a passing case still waiting for
    its green whose test file, or test code it imports, changed since its red ("test code changed since its
    red and it passes"; a `revised` entry naming such a case, or a passing new case, runs it on the base
    instead, below); a failure on a missing export, a type or syntax error, a timeout, a stub thrown at import
    or before the assertion; a file holding `.only` or `only: true`; a file whose run reports no case, `red`
    and `green` alike, with why the package's vitest configs (every `vitest*.config.*` and their `projects`,
    read as files) give: `ran no case: the file belongs to <config>, which the default config does not list
    (projects)`, `ran no case of the file` (the default config holds it: an empty describe, no test call; or a
    config cannot be fully read - an `include`, `exclude` or `projects` entry that is no string literal or
    inline object, such as an imported constant, a spread, a call or a glob of config files - and may hold
    it), `every case is skipped` (only `.skip` / `.todo` / `.skipIf(true)` cases; the gate, which only
    collects, maps each case the run reports to its test call, so a case a helper registers counts as run),
    `every case was skipped at this run by a run-time condition, not by the source: make the cases run here
    (sync the data they read, set what their condition reads), then run it again; a skipped case proves
    nothing` (a run that skipped every case, at least one case the run selected going through `skipIf(<expression>)`
    or `runIf(<expression>)` whose argument reaches a name, a call or a member access a run decides, and no
    `skipIf` / `runIf` on its path with a source-decided argument such as a literal, no `.skip` / `.todo`, no
    `{ skip: true }` / `{ todo: true }` on the case or a suite around it: every other all-skipped file, such as one where a suite hook failed, keeps `every case is skipped`; the
    cases are listed with hashes, so a person accept reaches them). A refused file is never frozen, and the
    gate's tdd step fails on it with the same reason, except for a run-time skip: the gate's
    collect gives no zero-case refusal (a collect cannot tell a skip at this run): it fails on `test code
    changed outside tdd red` and `missing receipt`. A file no runner holds (a Playwright spec, a type test)
    is no test file: it leaves the selection with `outside  <file>  not a test file of a known runner (no
    vitest config includes it, no node:test import)`, is never refused nor frozen, and never fails the gate.
    A case the same as at the base is marked unchanged; a case the lot
    accepts is marked accepted (an `accept` entry counts only with its evidence in the lot store, written by
    `lot accept`: a passing case `tdd red` judges on the lot base records its verdict - existing behaviour
    (passes on the lot base), written after the code, or no verdict - which `lot accept` reads; a run measured
    from another base (a `--base <ref>` off the lot base, HEAD without a base branch) may already hold the
    code, so a case passing there records no base verdict: it proves nothing. In a lot, the line of a case refused
    as written after the code names the route that proves it, `lot revised` in a test-writer station (by the lot's
    state: in the running one, after a start, or one that reopens a landed lot, the answers of open questions first),
    then `tdd red`, which judges it on the lot base; a lot no station takes names none. It then names the accept a
    person signs, `with no red of it in a review round, a person
    accepts it from the main checkout: dialecte lot accept <case> "<reason>" --by <who> --lot <lot>`, unless the
    case holds a red, which leaves an accept no evidence; an entry without its evidence is
    shown on its case's line and not counted), unless it is proven red then green at its current test call (an
    acceptance never overrides a proof: it goes the normal path, no accepted receipt, and the line adds
    `acceptance not needed (proven red → green): it can be removed from the lot file`); a green case whose
    test code changed around it is kept and flagged `test code changed around it` (the next step adding a case
    to a green file); a case never proven green (only unchanged, accepted or revised) is kept without a flag,
    and no receipt. A file with a refusal still records its other cases' receipts, the refusals kept as
    evidence; it is frozen when one of its cases is red (those need no re-red; the refused case stays
    unproven), else recorded open in the run's freeze entry, with its hash and its refused cases, unless a
    freeze stands at its bytes (a targeted or no-edit re-red keeps a frozen file frozen); the summary ends `;
    open: <files>`. A targeted red of an open file keeps the refused cases it did not judge again. Green, the
    gate, the commit hook and `tdd status` read an open file as open, never as changed outside tdd red: every
    case of it is refused at green with the open note, and each prints the file's block (`open  <file>  ...`,
    each refused case with its reason and route, `then dialecte tdd red`) until a red freezes it.
  - Two cases of one run sharing a file, a project and a name share one id, and a receipt names one case: every
    case of such a group is refused (`red` and `green`), whatever its state, with `2 cases share this id
    (lines 12, 12): <hint>` (a case without a location prints `?`). The hint is `rename one` for two plain
    calls; for a case of an `.each` / `.for` table (or under one) it says to name each row by a short distinct field
    (`$name`): vitest prints any array as `[ Array(n) ]`, so two rows can read the same. The cli sets vitest's title
    truncation itself, so the runs name a case by its whole title and a package sets nothing. A member
    the run does not judge (skipped, filtered out by `-t`, not targeted by `green`) gets a `duplicate  <case>
    <reason>` line and no receipt. The cases of the group stay out of the move matching, the rest of the file is
    judged as usual, and the exit is 1. `--json` holds `duplicates: [{ file, project, name, lines }]` (empty when
    none). The `gate`'s tdd step fails (`duplicate case ids in <n> file(s): <files>`) and the card's tdd section
    lists `✗ duplicate id  <file>::<name>  lines 12, 12` per group, so the hand-over is BLOCKED. A receipt
    recorded before under an id now shared never counts.
  - A red records the case (file, full name, project), the hashes of its test file, of its own test call
    and of the production files, the failing message and the time. It is flagged `rollback` at a
    production state the case, or the lot, had already left: a production file moved back from the
    newest content the lot reached to its content at the base or at an earlier receipt. A receipt flagged
    `rollback` is written but never counted: its line carries `not counted (production rolled back)`, the
    summary adds `, <n> not counted (rollback)`, the run exits 1 (`--json` holds `notCounted: <n>`), and the run prints
    the `rollback:` line naming the files, then the route of its kind (a red: prove the code put back first with `tdd
    green` of the cases already green, or once production moves forward, then `tdd red`, then `tdd green` at production
    not moved back; a green: run `tdd green` again with the cases already green, or alone once production moves
    forward), ending with the way out for a lot with no case green yet: production stays as it is, a person voids (`lot
    voided`) the red of each case whose receipts were taken at the later code, then `tdd red`; a voided case needs a
    new red and its green, or a person's signature (a package new in the lot has no such way yet). That alone does not
    fail a red run when each such case keeps an earlier red that counts (the case's own, at its call text now, not
    outdated by a later freeze, with no counted green since, and the helpers, fixtures and snapshots it was taken over
    as they were then): one line then says so instead of the route.
    The ledger keeps, per base and per production state a receipt
    names, the content of each production file changed since that base. The receipts are walked in
    order: an advancing green (a green not flagged `rollback`), or a receipt at a state moving nothing
    back, makes its state's contents the newest; a put back only reds, refusals, flagged greens or
    unchanged receipts saw stays put back and adds no content, so a later red there is flagged again, a
    restore is not, and a step an advancing green proved (an experiment undone and kept) is the new newest.
    A green run taken at code put back does not advance the state while it is flagged: a flagged green
    counts later only once production moves forward, or once a green of an already-green case, not flagged,
    advances the state. The flag is per case: a green case is flagged `rollback`, with the same lines, only
    when it has no unflagged green receipt before (of the same file, name, project and test call; a refused
    run is no green, a flagged green is none either): a refactor that keeps proven cases green (drops a file
    the lot added, puts a file back to its content at the base) is not flagged, and in a run mixing both only
    the case never proven green is, a green run proving a case for the first time there is. Content the refactor
    moved away stays reached: bringing it back later flags the reds and the first greens taken there.
    A state read at another
    base, a lot committed since, is not compared;
    `red after green` when the case's own last receipt is a green (or a kept one) at the same production state;
    `red on base` when a revised case earned it on the base's production (below), its production hash the
    base's. `tdd status`, the hand-over card and `tdd status --legend` show the flag.
  - In a store lot's own worktree, `tdd red` is also refused (exit 2, no step, test, receipt, freeze or event)
    when production changed after the last edit station ended and no edit station is open. The refusal names each
    file, the station, its run and the way back: undo the change in the worktree, from the tree that station handed
    over; to make a case fail, edit its test in a test-writer station. The two whole trees are compared, each file
    judged by its own package. The station compared with is the last edit station that has a start, changed
    something and kept one lot base from its start to its end. At another lot base (a rebase), with no recorded lot
    base or tree, or when a read fails or an events line cannot be read, the red is taken under one `!` line saying
    that it was not checked; the end of the next edit station that changes a file closes it. Outside a lot, and
    before the first such end, nothing is compared. `tdd green` is not concerned.
    Each `red` receipt of a run that was not checked holds why, with the lot base at that end and now
    (`driftUnchecked`). A red carried from another lot or moved from an earlier case holds the mark of the red it
    is taken from, and none when that one has none. While a case's last red that counts (not voided, not flagged
    rollback) holds a mark, `lot review` and the hand-over card list the case; a later checked red takes it off.
  - A rollback red is refused whole (exit 1, one `refused` entry at this production, no receipt and no freeze, then
    the route of its kind): a production back at a state the lot left after a green (`red refused: production is
    back at a state the lot left at <at> after the green of <case> (rollback)`; its route: `tdd green` of the cases
    already green, then `tdd red`, or the no-green clause, a person's `lot voided`), or a guard case failing at a production other than the
    one its last guard receipt (green or kept) was taken at (`red refused: <case>, green at <at>, fails at this production: production went back
    on a green`; its route, in the test station: edit the case's call and declare it with `lot revised`, then
    `tdd red`, or put its test file back as its last red froze it, `tdd green` of it, make the change again and
    `tdd red`; a case deleted instead keeps its red until a person retires it with `lot gone`). A guard case
    failing at the production its last green or kept receipt was taken at is not refused: it is judged red,
    flagged `red after green` unless a case-form `lot revised` names it. A receipt a person voided or retired
    weighs on neither refusal, on no `rollback` flag and guards nothing. A guard case is a case of a changed test file of the lot
    whose last receipt (refusals left out) is a green or a kept one, at that receipt's test call, its dependent test
    code as frozen. For a guard taken at another production, each changed helper, fixture or snapshot it depends on
    is either at the bytes of its green (those of the newest freeze before that receipt), or as its newest freeze left
    it and not set here: the case is left out at the production of a red that froze the file at these bytes after
    that receipt and did not take the case as a guard, so the same `tdd red` run twice gives the same answer; at any
    other production it guards again, and so does a case green again since. Such a red writes its production on its
    freeze; a freeze without it (an older build) leaves the case guarding, and freezing the same bytes again does not
    change that: it takes new bytes or a new green of the case. One limit: a case kept at new helper bytes, then the
    old bytes frozen, then the new bytes back with production broken, is accepted on every run until the next
    production edit. The guards the red's own run holds are read from it; a guard taken at another production that the run does not
    cover runs apart, in one runner call of its own inside the same `tdd red`, before any receipt is written, and one
    taken at this production that the run does not cover is not run at all: the red that runs its file judges it; a guard that failed runs once more alone (passing
    alone: `<case> failed once, passed alone (flaky?)`, the run goes on). After that call production is read again:
    moved, the run is refused (`red refused: production changed while the guard cases ran; run tdd red again`).
  - The production hash is taken over git's tree of the working files (HEAD with the changed and untracked
    unignored files laid on top), listed once: each production path by its mode and the blob git commits for
    it, a link by its target text (never followed). No production file is read one by one and the index is never
    read, so a deletion or a rename staged after a green, or a partial commit's index, changes nothing. A folder
    git lists as one entry (a nested repository, untracked or tracked) refuses `tdd red` and `green` before
    anything runs or is recorded (exit 2, on standard error: `<path> is a folder git lists as one entry (a
    nested repository); tdd hashes files and links only: add it to .git/info/exclude or remove it`). A path a
    skills sync wrote in a host folder (a skill its folder's `.dialecte-skills.json` lists, a `dialecte-*`
    station agent file and the settings file the manifest records as created) is not production until a commit
    holds it; a path HEAD holds always is, and a manifest outside the host folders hides nothing. The manifests
    and the paths HEAD holds there are read once per run.
  - The run freezes each test file without a refusal, and a changed helper, fixture or snapshot only when
    a case of a file depending on it went red, or was recorded revised, in that run: what it imports
    (relative, tsconfig `paths` or vite alias, barrels and re-exports followed through test code; a
    package name is a dependency, not test code), a changed file whose name its test code mentions, or
    the text of a production module its test code imports directly (a constant naming a fixture; one hop
    into production, never further, and the module itself is production), its own snapshot. Every
    dependency found by import is followed in turn, and one found by a name written with its folder
    (`fixtures/scan.ts`, a full path): it brings the files it imports (`import type` included). A bare
    file name (`index.ts`) may be another file: the changed file it names is a dependency, not followed. The
    `setupFiles` of the package's vite or vitest configs (test code no test imports) are a dependency of every
    test file, followed as an import: a red freezes a changed one, a `revised` entry naming it lets a red
    freeze it. A helper no red covers stays unfrozen, and the gate fails on it, unless a `revised` entry names it
    (below). An accepted or unchanged case freezes the data it reads (a fixture, a
    document, a snapshot), never a code helper: a changed `.ts` helper only such cases depend on stays unfrozen, and
    `tdd red`, `tdd status` and the gate name its two ways out (move its code into the test file, or
    `lot revised <helper>` in a running test-writer station, then `tdd red` with no file named). A Vite import query or fragment (`./x.worker?worker&url`, `?raw`, `?url`, `?inline`, `#part`) is
    left out of the file the import names; a specifier starting with `#` is a subpath import. The files of
    the change an `import.meta.glob(...)` of its test code matches (a pattern relative to the file, `/` for
    the package root, or a vite alias; a negated `!pattern` leaves its files out and names none) are
    dependencies too, followed like an import. An import that looks local (`@/`, `~/`,
    `#`, a `paths` or alias prefix) and resolves nowhere refuses its file, naming the import as written.
  - A changed test helper no changed test file depends on is frozen by `tdd red` through the unchanged test files
    importing it, when they pass with it; one failing, or none importing it, leaves it unfrozen with the reason (a
    `revised` entry naming it still freezes it).
  - Suite infrastructure: the files the vitest configs name in `setupFiles` and `globalSetup`, and the test
    helpers they import, are production for tdd. A lot fixing the suite gets red on the infrastructure as it is,
    green once fixed. A helper no setup file imports, or one that test files other than its own unit test reach
    too (an assertion helper), stays test code.
  - A test-code file moved with its bytes as at the base (git's R100: a deleted path and a new one,
    added or untracked, holding the same blob) is no change: a moved test file's cases are `unchanged`
    with no receipt to hold, its old path lists no deleted case, a moved helper or fixture waits for no
    freeze. `tdd red` leaves such a file out; `tdd green` runs it, refuses a case that fails and records a
    passing one `unchanged` at the production now, and the hook proves its cases at the production committed.
    A move stays within one kind (a test file to a test file, other test code to other test code;
    an empty file never pairs): a test file renamed off (`a.test.ts.off`) lists its cases deleted, one
    renamed on is a new file. A move with an edit git still pairs as a rename is a changed file read at the
    base at its old path: its untouched cases are `unchanged`, an edited one needs its red, a case removed in
    the rename is deleted at the new path. A move with an edit git does not pair is a new file and a deleted
    one. A change that only deletes test files lists their cases `deleted` in the gate's `tdd` step.
  - Cases moved out of a test file (a file split in several, a case cut out into another file) keep the
    base's proof with no declaration. A case of a new or changed test file is `moved` when its test call,
    by tokens (those its case hash reads), under the same describe path, is in the base text of a test
    file the change deletes, or of a changed one that no longer holds that call under that path, and its
    own file's base did not hold it; a case of the same name and project matched in two files is moved
    from neither (`ambiguous  <case>  in <files>: moved from none of them`). A moved case is a case of the
    base: `tdd red` records it `unchanged` when it passes (and freezes the helpers its file depends on),
    and with no receipt yet `status`, the gate and the card read it `unchanged`. `status` and the gate's
    details print one line per source file, `moved  <n> case(s)  <old file> → <k> file(s)`, with
    ` · test code changed around them` when a target's code outside its test calls (imports, hooks, helpers,
    under the describe paths it keeps) differs from the source's base, read by the same tokens; the card's
    tdd section shows the line, and a deleted source is reported by it instead of as deleted. A case a
    helper registers (the call at its location is no test call: `checkRow(row)`) is `moved by name` when a
    test file the change deletes, or that registers fewer cases now, registered one case of the same name
    and project through a runner at the base:
    `moved by name  <n> case(s)  <old file> → <k> file(s) · runner changed: <base call> → <new call>`. Those
    base names come from one collect-only run of the base files (no test executes), paid only when a split
    is detected statically (a test file deleted, or a changed one whose base ran a registering statement
    outside its test calls, by tokens, that it no longer runs; a row added to a table is no split), in a
    scratch copy of the base tree outside the worktree removed after it, bounded
    at 5 minutes; `status` prints its duration (`base collect  <n> file(s)  <duration>`).
  - A lot rebuilt with `lot start <brief.json> --from <lot>` (see `lot`, "Rebuilding a canceled lot") carries the
    red of the canceled lot for a passing case of the change nothing else proves: no receipt of it but refusals, no
    `accept`, `revised` or `moved` entry naming it. The case carries when it stands as the canceled lot's green of
    it stood: the same test call, test file and test code it depends on (each helper as the last freeze before that
    green held it, else as the canceled lot's base held it; a pytest file's conftests as its freeze recorded them),
    and every production file of that green's state and of today's state at the content it had then (a path a state
    does not name read at its base). The first green of the canceled lot that matches is the one compared. The red is
    recorded at that red's production state, its flags kept and `carried` added, with
    `carried from <lot>: its red of <time>` on its line and `carriedFrom` in the receipt (and `overlaid`, the
    lot-added constants and types files laid over its base run, when it has any); it then runs on the base's
    production like a moved case, and passing there is refused (`carried from <lot>, but it passes on the base
    production: the carry proves nothing`). A case that cannot be carried is refused in place of `it ran green: this
    test proves nothing yet` with `not carried from <lot>: <why>` (its test call, test file, a helper, its conftests
    or a production file differs, naming it; the canceled lot proved it otherwise than by a red, holds no green of it,
    recorded no production state for that green, or its base no longer reads). A case accepted, revised, of the base
    or with a receipt of its own is judged exactly as without a source. Greens are never carried: `tdd green` runs
    each carried case at today's tree. A red a person retired (`lot gone`, `lot voided`) is not carried: one retired
    in the canceled lot is refused with `not carried from <lot>: its red was retired by <who>`, and a case whose red
    is retired in the rebuilt lot carries nothing from then on. `carry.json`, `carry/ledger.json`, `carry/lot.json` or
    `carry/retirements.jsonl` in the lot folder unreadable, missing or changed since the start (their sha256 recorded
    in `carry.json`) refuses the whole red run, exit 2, naming the file, nothing recorded.
  - `green` runs the changed test files: each case needs a red receipt, its file, its test call and its
    test code as frozen, production changed since its red ("nothing in production changed since red"),
    and a pass. A case with a red receipt that the run gave no verdict in its project (its file failed to load
    there, it was skipped, or its project does not run the file) is refused at every green that runs its file,
    naming the case and the project (exit 1, no receipt); `status`, the commit hook and the gate's tdd step print
    the same `refused  <case>  <detail>` line, and the gate and the hook fail on it; a case defined in some projects
    only is asked in those.
    The red of a case that left its file, earned by a wrong test form, is retired by a person with
    `lot gone <case> <reason> --by <person> --lot <lot>`: it is no longer owed, every receipt of the case up to the
    retirement is skipped as `(retired)` (`status`, the hand-over card), and a case put back under that name starts
    without them (its own red or accept is needed).
  - A `green` that names a test file or a case checks no claim: a lot's claim waits for a whole green. When it
    passes while the lot's walk asks one, a last line after the summary says so and names `tdd green` with no file
    named (`note` with `--json`, the key of a named red's note too; absent otherwise).
  - `status` prints each case (red, green, unchanged, accepted, missing receipt, test edited after red,
    with its flags), one `skipped  <case>  <receipts>` line per case with receipts the read rule skips
    (below; the gate's details too), each open file's block, the test code changed outside `tdd red`, and the cases the change
    deletes. A test
    call of the base gone without a title (an `it(name, ...)` whose title is a variable: an edited call
    looks deleted) prints `deleted <file> a test call of the base is gone`; when a `gone` entry of
    `.dialecte/lot.json` names its file (a path or a glob), it prints
    `gone <file> a test call of the base is gone (<reason>)` instead, in the gate's details too. A titled
    test gone and a deleted test file stay `deleted`. A changed test file whose run reports no case prints
    `refused  <file>  <reason>` (the reasons of `red` above), one no runner holds `outside  <file>
    not a test file of a known runner (no vitest config includes it, no node:test import)`. A ledger that cannot be read is refused with its
    path. A case with a red receipt that the change gives no verdict (its file no longer holds it, its file left the change: `left-change`, or its project is
    no longer run; no retirement) prints the `refused  <case>  <detail>` line `tdd green` prints, after the
    `cannot list` lines. A `lot moved` entry whose source red retired through its target (the target holds its own
    red, or a counted revision and a red recorded as answering the source's; nothing was carried) prints
    `superseded  <from>  retired through <to>`, in the gate's details too; the red is not owed again.
    A source red leaves the open set through a `lot moved` entry only by the rule below. `tdd red` records on a red's
    receipt the earlier reds it answers (`movedFrom`: the earlier case and the time of its red): a red it carried names
    the red carried, then what that one names; a red of the target's own names the latest red of each earlier case the
    `moved` entries give, only when the target then holds that red's call (and the earlier case is no other case of the
    same loop or table call in that file) or is declared `lot revised` (counted). It is written while the `moved` entry
    stands, so record the move before `tdd red`; a red recorded again is another red.
    For each source of the entry and each of its targets, the first of these that applies decides:
    1. the target holds a counting red at its current call, or a counted `revised` receipt there together with a
       counting red of its own, at any call, proven green at that call, whose `movedFrom` holds the source's
       latest red: the red retires,
       whether or not the run runs the target (the target is then asked by name);
    2. the run does not judge the target (skipped, not targeted, not collected): still owed;
    3. the target's file moved with its bytes: it retires when the target holds the call of the source's latest red,
       else it is owed;
    4. the target holds an accepted, unchanged or revised receipt at its current call: still owed (it passes on that
       proof, nothing asks the old red);
    5. no proof at its current call: it retires when the target holds the call of the source's red or is declared
       `lot revised` (counted), else it is owed; `status`, `green` and the gate refuse such a target until `tdd red`
       judges it.

    A source no target takes stays owed, and an entry that retires none reads `in-use`, so it prints no `superseded`
    line. For a file entry a case takes only the red of the same name. `tdd status` and the gate name no target: they
    count a target as judged when it is collected and not skipped as written. A moved base case with no receipt reads
    `unchanged`, except while a source red is still asked of it (the same call, or declared revised): it then reads
    `missing receipt`. `tdd green` with no test file new or
    changed still refuses (`no test file new or changed since the base`) and, when a red's file left the change, adds that red's `refused  <case>  <detail>`
    lines. `--json` answers the state: `cases`, `duplicates`, `unfrozen`, `openFiles: [{ file, refused: [{ row, reason }], editedSince? }]`, `findings`, `unlisted`,
    `unaccounted: [{ testCase, reason }]` (always, `[]` when none), `movedUses: [{ entry, use }]` (each
    `lot moved` entry with its use: `carries` (its red goes to the target), `carries-accept` (its accept goes
    to the target), `superseded`, `in-use` or `unused`), and, only
    when there are some, `zeroCases: [{ file, reason }]` (the refused files) and `notVitest: [<file>]` (the
    files out of the selection).

  - An accept that does not count says why and names its route under the case's line, in `status`, `red`,
    `green` and the gate's tdd step: `accepted, receipt not written: run dialecte tdd red <file>` when the
    store backs the entry and no run wrote the `accepted` receipt (the gate's `test code changed outside tdd
    red` failure says it once per file, before its tail); `accept of another version of the case: ...` when
    the test edit changed the case and no accept line stands at it, with both routes: the lane's, when `tdd red`
    says the case passes on the lot base (`dialecte lot accept <case> "<reason>"`), else the person's
    (`from the main checkout: dialecte lot accept <case> "<reason>" --by <who> --lot <lot>`); `accept of
    <case> retired: revised` when a counted revision of the case replaced the accepted text; an entry the
    store does not back for another reason keeps `accept without evidence: <why>`. The notes name the verbs,
    nothing runs them, and no status, verdict or exit code moves. `status --json` adds `unverifiedKind` to
    each declared accept the store does not back (`no-lot-store`, `no-accept-line`, `not-read`,
    `other-version`, `file-changed`, `no-evidence`, `retired`), beside its unchanged `unverified` text.
  - An accept counts for the version of the case it names. A line at another version counts nowhere, even when the
    case still passes on the lot base. What limits it: an accept that stands is not checked against the base again
    when a helper or the base changes, until a later run records a verdict at its version; with the ledger lost, an
    accept a red or a later base failure had voided counts again, and one that stands by its line alone is not
    judged again when the base moves. When a re-judge recorded that an accepted case fails on the lot base, and the
    base moves or a helper is edited so that it passes there again, the first `tdd red` refuses the case and the next
    one accepts it.
  - A case whose proof stands at its file's bytes while the file is open there (the red that judged it refused another case of the file) reads `test edited after red`; its line carries the open note, and the file's `open  <file>` block names each refused case once: settle each, then `tdd red`.
  - `status --flags` prints only the cases whose receipts carry a flag, with their flags.
  - `status --legend` prints the tdd terms of the hand-over card, each in two lines: what it means, and
    whether to look. It needs no package: it works from any folder.
  - One base for `tdd red`, `green`, `status`, the gate and the commit hook: the lot base, HEAD's fork point
    from the base branch (`dialecte.baseBranch`, origin's default branch, `main`, `master`; the newer of the
    local branch and origin's), or, for a store lot started on another open lot (`lot start --on`), from that
    parent's line (`lot land` takes the base once the parent merged). A rebase onto the base's new commits
    moves the base with it, so a green taken before the rebase still counts after it, and a plain `tdd green`
    proves the lot's committed cases again after a production change, whatever their proof (the hook's refusal
    of a case not proven at the production committed names the base all the same). `--base <ref>` measures from where HEAD leaves `<ref>` instead. With no base branch
    found and none configured, the change is measured from HEAD; a configured base branch that names no branch,
    or a lot base git cannot read, fails the command. The first details line of the gate's tdd step (none when
    the step is skipped) reads `tdd base: <short sha> (<source>)`, the source one of `--base`,
    `lot base <ref>`, `HEAD (no base branch found)`.
  - While a merge, a squash merge or a rebase is in progress in the worktree, `red` and `green` refuse (exit 2,
    nothing run, no receipt): finish it and commit it first (a squash merge: undo it, merge without `--squash`).
  - Once the base has moved since the lot's cut, an untargeted `green` also runs the test files the base changed
    since then (not those the lot changed). A case that fails here and passes on the plain base is refused with the
    route; one that fails on the base too is named `arrived` and not counted; one the base cannot judge, a file that
    cannot load, a run that fails or a cut that cannot be read is refused. A file that runs no case is named `outside`
    and not counted. A case the lot stops from running is not noticed yet. No receipt is written for an arrived case.
  - Test code is read through one presence map of the change since the base (`git status` and
    `git diff --name-status` against the base, git's rename pairs included): each path is added, changed,
    renamed or deleted, and a test file deleted on disk (plain `rm` or `mv`, staged or not) is a deleted file,
    never opened. A `gone` or `moved` entry of the lot file naming a path the change leaves present and
    unchanged, or one known nowhere (not at the base, not now, not in the receipts), refuses `red`, `green` and
    `status` in one line ending `drop it: dialecte lot gone --remove <path>` (or `lot moved --remove <from>
    <to>`), before any run; a glob is never refused this way (the gate names an entry that matches nothing as
    unused).
  - Test code is compared by the leaves of the parser's syntax tree, each file parsed by its extension
    (a `.ts` file is no TSX): whitespace, comments (except the ones a tool reads:
    `@vitest-environment`, `@jest-environment`, `@vite-ignore`), quote style, statement semicolons,
    trailing commas after an element and the order of import statements between side-effect imports
    are formatting (a formatter pass needs no new red); template literals count by their raw text; any
    other edit is a change. The receipts are a version-3 ledger: an older one is refused, to be moved
    aside. A repository without a commit is refused in one line.
  - A package whose test entry is production code declares it:
    `"dialecte": { "tdd": { "production": ["src/test"] } }`; the test files, fixtures, snapshots and
    `*.script.ts` under such a folder stay test code. `testCase.only ? it.only : it` is no focus marker.
  - A test helper is test code only under a test or fixture folder (`test/`, `tests/`, `__tests__/`,
    `fixtures/`, `__fixtures__/`) or as a snapshot; under a folder the package declares production, only its
    test files, fixtures, snapshots and `*.script.ts` are. A helper beside the test files is production: it is
    judged on the base as production, and moving it into a test folder later reads as a production change. Put
    a new helper in a test folder from its first commit. `tdd red` refuses, before anything runs or is
    recorded (exit 1), while the lot adds a source file outside a test folder that imports a test runner
    module or test code, directly or through another such file, and no receipt holds it yet, naming each
    file and the move; a file production code of the change imports (directly or through such files), a file
    in a declared production folder, a setup file and a file a receipt already holds are not named; a helper
    that imports neither is not seen (it stays production); a declared folder turns its `__tests__/` helpers
    into production, so declare the narrowest one.
  - A case edited at review after it was proven is declared in `.dialecte/lot.json`
    (`"revised": [{ "case": "<file>::<name>", "reason": "<why>" }]`). It needs an earlier receipt of
    the case (a red, an unchanged, an accepted one), not necessarily a red, or to be a case of the base:
    its file exists at the base, every title of its name written as a string now is written there too,
    and, when its own title is the literal title of an `it` / `test` call at the base or now, the base
    holds such a call with its describe path (a computed describe title, a `describe.each` /
    `describe.for` format, matches any; a `describe.skipIf` / `describe.runIf` suite counts by its
    title) and the file now no more of them (a test moved to another describe, or a string of that title
    removed elsewhere, is no proof); a row of a `$key` format (an `.each` / `.for` call) is of the base
    when the base holds a call of that format under the same describe path and the file now no more of
    them, and every value the row renders is a plain single-quoted string, never empty, written as a
    string literal at the base and no more times now (a number, an object, a value holding a single
    quote, a backslash or a control character, and a format with a `%` token are no proof); otherwise
    (a `%s` table row, a computed title) its own title is written as a string there and no more times
    now. A new case (a new file, a new title, a row added to a table) no `revised` entry names still
    needs a red. A passing case a `revised` entry names that is not
    provably a case of the base (a new case, a title the file computes and the base does not write), or
    one still waiting for its green whose own test call changed since its red, is run once more on the
    base, the base as round 0: its file runs, filtered to the case, under the same runner, in a throwaway
    copy of the base's tree in the temporary folder (`git archive`; a `node_modules` folder of its own
    linking each entry of the package's but its caches, so Vite writes its cacheDir and bundled config in
    the copy) with the lot's current test code laid over it (test files, helpers, fixtures, conftests,
    snapshots at their current bytes, the deleted ones removed; production stays the base's, except the
    `*.constants.ts` and `*.types.ts` files the lot adds, laid over too, named in the receipt's `overlaid` and
    on the case's line (`with <files> laid over the base`), so a test importing one is judged on its assertion,
    not on a missing module. A `*.constants.ts` or `*.types.ts` file the lot modifies is laid over too, only when
    the change is additive (read through the syntax tree: every base statement and import kept, only new
    declarations, imports that resolve added), and its line then adds `of which <files> modified by additions
    only` (receipt: `overlaidAdditive`). A modification that changes or removes anything is declined and the base
    keeps its bytes. A case of such a run that would be a red (a failing assertion, a stub's red, an error in
    production) and that itself reads, in its own test file, a new export of a declined file (a name the base file
    lacks and the lot's file exports as a value, not only as a type) is refused, since the red may be an `undefined`
    read: `its red on the base may be an undefined read, not a proof: the case reads <name> of <file>, which the
    base lacks; assert what the production does, with that value written in the test code in place of the name,
    then run tdd red again`. No entry converts it. Once the value is written in the test, the case no longer reads
    the name; with the code already written, an exact `lot revised` entry on the case is what lets the base record
    its red. The other cases of the file are judged as usual. A namespace import counts the names it reads, `L.X`,
    `L['X']` or destructured, and the whole namespace when it is passed on. A renamed file keeps the base's bytes. A
    case that reads a name the lot adds to production the base holds (an export, or a key of an exported object,
    declined file or not), or a module the lot adds, in the code it reaches, in a test-code dependency it imports or
    in a laid-over production file reachable from them, and fails on the base with an error, a type error or a
    missing export, is `cannot run at base`: the base cannot judge it, so it is never a red (a red by assertion is
    still a red, with the one exception of a new export of a declined file above). An exact `lot revised` entry
    (file::case) records it revised; a file or glob entry is refused with the exact-entry route, and with no entry
    in a lot the refusal names that route too. The line
    `  cannot run at base: <file> reads <names> of <target>, which the lot adds` is printed under the
    case line (names, then keys as dotted paths, such as `LINES.fresh`).

    What a case reaches: its test call (of a literal `it.each` / `it.for` table with one element per reported case
    and no name used twice, its own element only), the suite calls around it, the hooks of the module and of those
    suites (fixture settings, `test.override` and `test.scoped`, count like hooks), whatever the file runs when it
    loads, each declaration of the file the reached code names, each write of the file to one of those, and the
    imports it names (a side-effect import always). A name is resolved by scope: a declaration or a write counts
    only when the block or function declaring it holds the reading code (a `for` head is such a block, a `var`
    belongs to its function), so another case's local of the same name is not reached. Code that reads a `for ...
    of` or `for ... in` variable, or a callback's parameter, from outside the loop or callback it takes it from also
    reaches the looped expression, or what the call taking the callback is made on and its other arguments: so a
    write fed by them, and the table of a sibling suite whose body hands its row to code run at load, are reached.
    Another case's callback and another row are not reached. When that cannot be told (a case registered in a loop
    or by a function, a file that is not TypeScript or JavaScript), the case is read as its whole file; a computed
    table, or one with a spread, is read whole. A load failure belongs to the file: the whole file is read.

    Limits of that reading:
    - Only TypeScript and JavaScript source files (as the source-file pattern matches) are read, starting from the
      test file and following value imports, `export ... from`, dynamic `import()` and `require` to the test-code
      dependencies and laid-over files (never `import type`, `export type ... from` or `vi.mock`), so a dependency
      reached only that way is not read (a pytest file keeps its own refusals). A specifier the run's resolver does
      not know, a production file that only re-exports and the names read through a dynamic `import()` are not
      read: such a case is refused as any failure the reader does not explain. A local that shadows an import is
      read as the import.
    - The evidence is not tied to the failure: a case that fails for its own reason and also reaches an added name
      or key (`O.fresh ?? 2` is such a read) is revised under an exact entry. A load failure carries the
      missing-module error code but not which module, so a file that also reads an added name is counted even if
      another module was missing. The exact entry, its reason and the printed line bound both.
    - A case that asserts an added constant of a declined file itself can be neither red nor revised: assert what
      uses the constant, or a person accepts it.
    - A key is seen only through a static read (`O.key`, `O['key']`, destructured one level without a default,
      `L.O.key`) of an object literal or an enum the module exports. No key is named for an object read whole or by
      a dynamic key, for an array, a `Map`, `Object.freeze(...)`, a call, an alias, a class static or a re-export,
      or for an object that may already hold the key: a spread or a computed key in the base, or a change in its
      module (an assignment, a mutating method call such as `O.list.push(x)`, `Object.assign`,
      `Object.defineProperty`). A key the base adds to an object through an alias, `Reflect.set` or a local function
      is not seen there, so the object is read as closed and the lot's writing of that key is counted as new (false
      evidence). What works for a key that is not seen: name the key statically in the test, or a person's accept.
    - Some reds that may be `undefined` reads are counted: a new export of a module that is no constants or types
      file, a new key, a new export of a declined file read only through a helper, a dynamic `import()` or a
      re-export in the test file, or behind an `export *` of the declined file.
    - A case can depend on a name in ways that are not seen: state that another case, or a hook of another suite,
      leaves behind by a call (`setLimit(FRESH)`) or in a global the case does not name; a write through a local
      alias (`const same = held; same.v = FRESH`); a call that another row of the same literal table runs at load; a
      condition guarding a followed write. A write or a mutating method call on a name the case names
      (`held.push(FRESH)`, `Object.assign(held, ...)`) is followed. Three rare shapes still give a false red: a call
      run by a suite callback's parameter default, by a class decorator or by a computed class member name. A loop
      or a call that registers sibling cases at load (`ROWS.forEach((row) => it(...))`) is read whole, so a name one
      of those cases reads refuses the case.
    - A name the lot exports only as a type (an interface or a type alias, also through an export list) is not
      evidence when it is imported without the `type` keyword, since the import is erased at run time (a name
      exported as both a type and a value stays evidence).

    The evidence is printed, never stored. Other accepted limits of the overlay: a local that shadows a namespace
    binding is read as the namespace (a refusal of a genuine red); an added initializer with a side effect; a
    `*.types.ts` change to an existing type is declined though erased at run time; an added file may import a new
    export of a modified file that is not laid over; the role is the file name, not its content; a constants file
    that holds a function is laid over like any other, so keep behaviour out of those files; an overlaid constants
    file importing a new export of a modified file reads `undefined` on the base, or throws there. A pytest
    file runs there with the lot's own interpreter (its `.venv`, `uv run --project <lot folder>`, or
    `python3`, resolved from the lot's folder), through a bootstrap that puts the copy's pytest folder first
    on `sys.path` and drops the current folder before pytest is imported, whatever the python's version (and
    the copy's folder first on `PYTHONPATH` for the processes its tests start). Red there for a real reason: a red receipt flagged `red on base` at the base's
    production hash, its file frozen as at any red; `tdd green` then proves it as any red. Otherwise
    refused, nothing frozen: `passes on the base too: the revision proves nothing; prove it red or accept
    it: lot accept <case> <reason>`; a thrown error (never an assertion or a stub's red, whatever its
    message says) that is a missing file or path by its code or name (`ENOENT`, `FileNotFoundError`, a
    module-not-found code for a relative or absolute path) `the base copy lacks a git-ignored input, not a
    proof` (under an exact `lot revised` entry the case is recorded revised with the entry's reason; under a file
    or glob entry, and with no entry in a lot, the refusal names the exact entry); a pytest package its
    interpreter holds installed editable (`direct_url.json`
    editable, an `__editable__` or `.pth` file of the project its `pyproject.toml` names) `the package is
    installed editable: a base run would import the lot's code`; a failure that is no red, with its kind's
    reason; a case that did not run there; a base run that outlives its bound. The base run is bounded
    (the head's red run is not): the longer of 2 minutes and 5 times the head run's time, never more than
    30 minutes, inferred, with no setting. Past it, the runner process of the base run is killed with its
    children (each runner invocation is bounded on its own: vitest with CI projects runs the files a CI
    project holds and the others apart, each run with the whole bound; a run whose runner has already
    exited is never reported timed out, and a process it left holding its output is still stopped at the
    bound), and every case of that base run is refused
    with `a case of this run did not end within <bound> on the base: bound the test itself (an assertion
    with a limit), then run tdd red again`, so one looping case refuses them all. Such a refusal judged
    nothing: it is no base evidence for `lot accept`. A moved or carried case whose base run times out
    keeps its carried red, as with any refused base verdict. The lot's tree is never touched: the throwaway folder (it holds
    its owner's process id) is removed after the run, and the next `tdd red` or `tdd green` trashes those a
    killed run left (older than the running process, their owner gone). Every passing case recorded revised
    (proven before, or a case of the base) is asked on the base too, in one run for them, apart from the cases a
    covering entry sends there: it stays revised and exit 0 whatever the base says, and its receipt holds the
    answer in `onBase`: `answer` (`passes`, `red` or `none`), with `none` the `lacks` (the production files the
    lot adds that the test loads) or else the `why` (the first line of the cause), the `base` commit and the time
    `at` of the run. A run measured from another base than the lot base starts no such run and records `none`.
    `tdd red` and the gate put the answer in words after the entry's reason, `tdd green` and `tdd status` after
    the case, and the hand-over card under the reason: `passes on the base too`, `fails on the base`, `the base
    can't load <files>` or `the base gives no answer (<why>)`. `tdd green` keeps the answer on the receipt it
    records again; a receipt of an older cli holds none and gets no words. `status --json` gives such a case
    `revision`: the `entry` that names it, its `reason` and the `words`.
    The words are true when they are printed: when a later red froze the case's file or a helper it reads at
    another text, or the lot base is now another commit (a rebase, a merge of the base branch), every surface says
    `its test code changed after the base was asked: run dialecte tdd red` or `the lot base changed after it was
    asked: run dialecte tdd red` instead (a `the run is measured from another base` answer keeps its words). With
    nothing changed, a `tdd red` measured from the lot base then asks again, under the entry that still stands, as
    it does for a receipt with no answer; elsewhere it says `revision not needed`. A `the base gives no answer` of
    the lot base itself is not asked twice.
    A case its entry made red on the base carries the `red on base` flag, which the gate keeps after later reds and
    greens: `status --json` and the gate record give it `revision` too, with `red on base` as its words.
    After a green, a red awaiting its green whose test code changed around it and that passes goes to the base
    only under the exact entry: a file, helper or glob entry, or none, refuses it, and the line names the
    `lot revised` command to run. The `case` may also be a file path or
    a glob over file paths (`scripts/**/*.test.ts`: `**` any folders, `*` and `?` within one), relative
    to the package root, without `::`: it applies to every case of the matching files, with one reason.
    A file or glob entry never covers a case whose last proof is a red still waiting for its green, and
    keeps the `red after green` flag of a case made red again; an exact entry covers both. An `accept`
    entry stays one exact case. The next `tdd red` records it as revised when it passes (a
    red when it fails) and freezes its file and the changed test code it depends on. A file or glob entry
    may also name a test helper (test code that is not a test file: a helper, a fixture, a constant beside
    the tests) edited at review while its dependent cases stay green: the next `tdd red` freezes it at its
    new hash and prints `revised  <helper>  <reason>`, when every changed test file depending on it
    is in the run and frozen by it with no case red (a refused file, a red still waiting for
    its green, or a changed dependent outside a targeted run leaves it unfrozen). Any changed helper left
    unfrozen with a changed dependent outside a targeted run is named on an `unfrozen  <helper>` line, and when the
    run exits 0 a note after the summary names the run that freezes it: `tdd red` with no file named for a helper a
    `revised` entry names; in a lot, for one none names, `lot revised <helper>` in a running test-writer station,
    then that run. A helper that no changed test file depends on (its dependents are all
    unchanged since the base) is frozen by any `tdd red` whatever its files, with the entry's reason. The new freeze makes the dependent
    cases' earlier green stale: `tdd green` proves them again. Without that red run the gate fails on the
    edit; `status` lists the revised cases, the gate and the hand-over card list the revisions (cases
    and helpers) with their reason, an entry (exact, file or glob) no revised case or helper used as a
    note. A `revised` entry covering a proven case nothing changed since its proof (same test call, test
    code as frozen) records nothing: the line reads `kept  <case>  proven before (<kind>)  revision not
    needed (nothing changed since its proof): <reason>`, and the entry stays unused.

  - A receipt counts only while its declaration holds (the read rule of `tdd red`, `tdd green`,
    `tdd status`, the gate and the card): an `accepted` receipt whose `accept` entry the lot file no longer
    holds, or that a red then a green of the same test call precede, and a `revised` receipt no `revised`
    entry (exact, file or glob) covers any more, are skipped, and the case reads from its earlier proof (a
    case whose file was frozen again after its green owes a fresh `tdd green`). Nothing in the ledger is
    rewritten; the flags are read from every receipt. A skipped receipt is named:
    `skipped  <case>  1 accepted receipt (no longer declared)`, or `(proven red → green before it)`.
  - What it cannot see: the receipts can be written by an agent with a shell; a deliberate throw in
    production looks like a stub; code written first, hidden, then a red taken at the base state, cannot
    be told from an honest red (at the first step the red's production is the base's). The flags and the
    refusals make the rest visible; the review reads the diff.

`tdd red` in a lot's own worktree first holds the lot to its design: while the lot needs a design that is missing, not
approved or stale, it refuses (exit 2), runs nothing and names the next `dialecte lot design` command.
