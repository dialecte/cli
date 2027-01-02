# dialecte lot

<!-- dialecte-reference: generated from the command map by npm run doc:generate; edit the map, not this block -->

A lot: started from a brief into the lot store, its declaration .dialecte/lot.json, and its review rounds in its lot or hand-over folder

```text
lot - A lot: started from a brief into the lot store, its declaration .dialecte/lot.json, and its review rounds in its lot or hand-over folder

  dialecte lot start <brief.json> [--effort low|medium|high] [--overlap-ok] [--by <who> --reason <text>] [--dry-run] [--simulate <scenario>] [--json]
  dialecte lot start <brief.json> --on <lot> [the options above]
  dialecte lot start <brief.json> --keep <why> [the options above]
  dialecte lot start <brief.json> --from <lot> [the options above]
  dialecte lot status <id> [--json]
  dialecte lot forecast [<id>] [--json] [--against <lot>]
  dialecte lot risk <id|folder> [--json]
  dialecte lot risk <id|folder> --effort low|medium|high [--class high|medium|light] --by <who> [--reason <text>]
  dialecte lot wait <id> [--timeout <seconds>] [--json]
  dialecte lot answer <id> <question> "<answer>" [--by <who>] [--json]
  dialecte lot result <id> [--json]
  dialecte lot prime <id> [--json]
  dialecte lot session <id> start [--host <agent>] [--json]
  dialecte lot renew <id> [--reason <text>] [--force] [--json]
  dialecte lot stop <id> --reason <text> [--by <who>] [--json]
  dialecte lot scope <id> [--drop <path>]... [--add <path>]... [--overlap-ok] --by <who> --reason <text>
  dialecte lot settings <id> [--json]
  dialecte lot settings <id> --repin --by <who> --reason <text>
  dialecte lot keep <id> --by <who> --reason <why> [--json]
  dialecte lot unkeep <id> --by <who> --reason <why> [--json]
  dialecte lot station <id> start <station> [--step <n>] [--round <n>] [--attempt <n>] [--agent <name>] [--executor host|command] [--vendor <name>] [--model <name>] [--tier <name>] [--effort <word>] [--session <id>] [--skill <name|path>]... [--skill-asked <name|path>]... [--event <id>] [--reopen <why>] [--json]
  dialecte lot station <id> end <station> --run <run> [--agent <name>] [--vendor <name>] [--model <name>] [--tier <name>] [--effort <word>] [--session <id>] [--skill <name|path>]... [--skill-asked <name|path>]... [--event <id>] [--tokens-in <n>] [--tokens-out <n>] [--tokens-cache-read <n>] [--tokens-cache-write <n>] [--tokens-total <n>] [--money <amount> <currency>] [--duration <seconds>] [--exit <n>] [--verdict <word>] [--suite <name>=<runs>]... [--handoff <file.json>] [--json]
  dialecte lot station <id> --from <file.json> [--json]
  dialecte lot station <id> skip <station> [--step <n>] [--round <n>] --by <who> --reason <text> [--json]
  dialecte lot exempt <reason>
  dialecte lot accept <case> <reason> | lot accept <case> <reason> --by <who> --lot <lot> | lot accept --remove <case>
  dialecte lot revised <case|file|glob> <reason> | lot revised --remove <case|file|glob>
  dialecte lot gone <file|glob> <reason> | lot gone <case> <reason> --by <who> --lot <lot> | lot gone --remove <file|glob>
  dialecte lot voided <case> <reason> --by <who> --lot <lot>
  dialecte lot moved <case> <case> <reason> | lot moved <file> <file|glob> <reason> | lot moved --remove <from> <to>
  dialecte lot mutation <off|changed|audit|gate>
  dialecte lot finding <id|folder> --round <n> --severity <blocking|should-fix|nit> --at <file:line> <finding>
  dialecte lot decide <id|folder> <finding> <open | fix-to-verify | fixed <round> [note] --by <who> | accepted <reason> | logged <where>>
  dialecte lot snapshot <id|folder> --round <n> [--beyond-cap --by <who> --reason <text>]
  dialecte lot choice <id|folder> --by <who> <decision>
  dialecte lot standard <id|folder> consulted <note> | not-consulted <reason> | outside <note>
  dialecte lot delta <id|folder> --round <n> [--worktree] [--json]
  dialecte lot recap <id|folder>
  dialecte lot verify <id|folder> --by <who> --note <text>
  dialecte lot report <id> [--json]
  dialecte lot report --feature <name> [--simulated] [--json]
  dialecte lot report --kept [--json]
  dialecte lot stats [--days <n>] [--json]
  dialecte lot export <id> <dir> [--json]
  dialecte lot brief <id> --from <brief.json> --by <who> --reason <text>
  dialecte lot describe <id> [--print] [--json]
  dialecte lot review <id> [--no-open] | lot review <id> --comments --round <n>
  dialecte lot approve <id> --by <who> [--reason <text>]
  dialecte lot design <id> [--from <file> | --from-plan | --approve --by <who> [--reason <text>] [--verdict <file>]... | --waive --by <who> --reason <text>] [--json]
  dialecte lot land <id>
  dialecte lot close <hand-over name|lot id|index>... [--json]
  dialecte lot close --feature <name> [--json]
  dialecte lot prune [<id>...] [--feature <name>] [--all] [--yes] [--json]

  every verb - the cli floor, read before any verb runs (wait included, help aside): a cli older
    than the version a repository the invocation reaches asks for runs nothing (exit 2, naming the
    path it was started by and its real path, both versions and where the floor came from; --json {
    schema, error, next: null }); the repositories are the current folder's package and those of
    each lot a word names (an id, an option's value or a word after --: the lot's worktree and
    repository, never the cli that started it) and of a brief's repository; a package's floor is the
    cli repository's own version, else the lowest version its @dialecte/cli pin admits
    (dependencies, devDependencies, optionalDependencies, peerDependencies); a pin with no lower
    bound (*, x, an empty spec, workspace:*, <2.0.0, an || alternative without one) or no semver
    range (file:, link:, a path or url, git+, a dist-tag, workspace:^ or workspace:~ with no version
    after them) asks for the installed cli's version (none installed: no floor); a package in a
    subfolder that does not ask for the cli takes the floor of the package above it, up to its
    repository's root; when the working tree's floor refuses, the base branch's tip is read and the
    cli is refused only below both (a release or pin-bump lot stays landable by the main checkout's
    cli); the highest floor across the repositories decides; equal or newer runs; a version the cli
    cannot read for itself is refused whenever a floor exists; the refusal names the fix: npm
    install in the package's folder and, from a linked worktree, the main checkout's own cli (cd
    <main> && npx --no-install dialecte <command> …), the same package path kept below the main
    checkout's top; tdd and handover are guarded by the same floor
  run-lock - lot land, lot snapshot, the agent form of lot accept and the case-form lot moved hold
             the lot's run lock (run.lock in the lot's folder; a snapshot of a hand-over folder of
             no lot: the folder itself) from their start to their end, land through its host calls,
             and tdd red, tdd green and the gate modes hold the same lock: a verb started while
             another holds it is refused at once, nothing written: <lot> is busy: process <pid>
             (started <time>) is running a record verb on it; wait for it or stop it (kill <pid>),
             then run this again (exit 1); only lot land prints a --json form of it ({ schema,
             error, next: null }), as do tdd and gate; snapshot, accept and moved take no --json; a
             person line (--by) and lot status take no run lock; the lock of a killed run is set
             aside by the next verb; a lock held by a live process that recorded no start time is
             refused with <lot> is busy: process <pid> holds its run lock and its start time is not
             recorded: if process <pid> is not running this cli, remove <lock> (never a kill)
  case-file-moved - lot accept (agent and --by forms), the case-form lot moved and lot gone|voided
                    <case> --by hash the file of the case before their listing and again after it: a
                    file that changed refuses with the case's file changed during the run: retype
                    the line (exit 1, plain text: these verbs take no --json; nothing written); an
                    accept line records the hash taken before the listing; an edit of another file
                    refuses neither
  every verb - a worktree never judges its own repository, read after the cli floor (help aside): a
    cli started from a linked worktree of the cli repository runs nothing when a repository the
    invocation reaches is a work tree of that same repository (exit 2, naming the worktree, the path
    it was started by and the main checkout's build to run, node <main>/dist/cli.js lot …; --json {
    schema, error, next: null }); an installed cli, the main checkout's sources or build, and a cli
    acting in another repository run; a linked worktree whose main checkout git cannot read runs
    nothing
  every verb - a stale build judges nothing, read after the self-judge guard: a built cli in a git
    checkout of the cli whose stamped commit does not hold the checkout's build sources as HEAD
    does, or that git does not hold, runs nothing, whatever repository it acts on (exit 2, naming
    the built commit and HEAD; --json { schema, error, next: null }); a rebuild may be running after
    a merge, so run the command again; if still refused, npm run build in the checkout, and while
    that build fails run the checkout's own sources, node <checkout>/src/cli.ts lot …; an installed
    cli and a run from the sources are never stale
  every verb - an option the verb's usage lines do not name is refused before the verb runs (exit 2,
    nothing written or pushed), a value option followed by another option needs a value, and a
    one-dash option is never taken as text; a text that starts with an option's name follows --
    where the verb takes a text, and stands after a word in a reason of accept, revised, gone,
    voided, moved and exempt
  streams - every result prints through one writer, standard output for exit 0 and for an answer (a
            lot's state, wait's and result's exits, a forecast's verdict), standard error for every
            other exit (a refusal, a failure such as a forecast record that could not be written),
            so redirecting standard output never hides a refusal; it is written whole after what the
            process already queued on both streams, the exit code set first; a reader that closes
            the pipe stops the writing without a crash line, the exit kept
  start - checks the brief (every refusal at once, exit 2), claims the next index, publishes the lot
          folder in <git common folder>/dialecte-lots/, makes the numbered worktree at the base
          commit with its .dialecte/lot link; --dry-run checks (the store list included), names the
          lot and the start to run next, writing nothing; exit 1 when the worktree cannot be made
          (the lot failed, nothing removed, next: lot stop); a link that cannot be made leaves the
          lot working with a note; every --json exit is JSON, a usage error { schema, error, usage,
          next: null } included (the --from with --simulate usage error and the unknown --simulate
          scenario error, exit 2, print { error, next: null }); before the new lot, a real start
          sweeps the settled lots of the repository (merged, past a grace of 10 minutes: their
          worktrees and recorded throwaways closed on the proof lot close asks, branches kept), one
          swept line (--json swept, or sweepSkipped when it did not run), then one line for each
          kept worktree whose node_modules it went to move and for each lot left because its records
          cannot be read or its repository is gone (moved or renamed); then it refuses a new lot
          under 15 GB of free disk (exit 2; a dry run refuses it too, sweeping nothing); it counts
          the worktrees made outside the engine, one outside the engine line (--json outside), never
          removed; a free disk that cannot be read is one line (--json diskUnread) and refuses
          nothing; a simulated start does none of the three
  start - also refused (exit 2, no lot made; a dry run too) while the settings of the brief's
          repository are refused: a value outside its policy bound, or a policy or settings file
          that does not read; the refusal names each. A simulated start reads none
  start - --keep <why> or the brief's keep (one line of at most 200 characters) keeps the lot on
          purpose from its start: its first keep.jsonl line, signed by --by (orchestrator in any
          casing recorded orchestrator) or caller, is written with its records before the lot is
          published (a simulated lot's too; --dry-run names it, keep: <why>, writing nothing), the
          start line and --json name it (kept: <why>); --keep and a brief keep together, or a keep
          or its signer holding a forbidden word, a path, a link, a reference or a plan entry id,
          refuse (exit 2, nothing published); after the start a keep changes through lot keep and
          lot unkeep only (lot brief refuses a changed keep)
  start - --on <lot> starts the lot on another open lot of the same repository (a stack): its branch
          is cut at that lot's branch tip, its stack.json records the parent only (where it forks is
          read from git when it lands), and the parent's scope is its base, never an overlap, at the
          start and at lot scope --add (every other open lot's still is); a parent that is unknown,
          damaged, not working or ready, of another repository or without its branch is refused
          before anything is written, before any other fault of the brief; lot status shows a stack
          line, on <parent> (#<change request>, <state>), the parent read through the one lot
          reader: merged once its landing is proven (its landed fact, git or the host), else its
          change request as the host holds it (open, draft, queued, closed, or the host cannot say:
          <why>), the hand-over card on <parent> (#<change request>) from files only; on <parent>
          (no change request yet) without one
  start - --from <lot> rebuilds a canceled lot (the value is a lot id, not a file): the lot it
          names, resolved in the brief's repository, must be canceled (a canceled transition or a
          registry abandoned entry), not simulated and not landed; a failed, working, ready or
          input-required lot is refused naming lot stop, a lot canceled by its abandoned.json marker
          only is refused until the run its marker names ends, a committed or landed one is refused
          (its work is on main), each before any fault of the brief, so a live lot of the same scope
          is never met as an overlap; then a lot of another repository, a worktree gone, receipts
          missing, not JSON, of another version or holding no production state, no base of them git
          can read, or a .dialecte/lot.json that does not read are refused together (exit 2, nothing
          published); the lot folder gets carry.json ({ schema, from, state, at, ledger,
          declaration?, retirements?, receipts }) and carry/ledger.json, carry/lot.json and
          carry/retirements.jsonl (the source lot folder's retirements of reds, when it has any,
          their sha256 as retirements), the source's bytes as read, before it is published; the
          start line names it (carry from <lot> (<state>): <n> red receipts kept for tdd red),
          --dry-run names it (would carry from ...) writing nothing, --json adds carry { from,
          state, receipts }; --from with --simulate is a usage error (exit 2)
  start - a met lot that merged on the host but was never closed is settled first: a pushed lot (its
          landing.json names a change request, or origin holds its branch) read merged by git (its
          tip in origin/<base>, or a squash read from the tree), else by the host when git cannot
          tell (origin not fetched), gets its landed.json and no longer holds its scope, printed
          settled <lot>: merged on <base> at <tip> (<how>); it no longer holds its scope (--json
          settled[]); a lot with commits on its branch after the landed tip, or uncommitted changes
          to tracked files in its worktree, still holds, printed ! <lot> merged on <base> at <tip>
          but <why>: it still holds its scope (--json settleWarnings[]); a dry run or a simulated
          start writes nothing (would settle <lot>: …); a lot not read merged, never pushed, or that
          the host cannot read holds as before
  start - a scope meeting another open lot goes ahead when that lot's work reads (its forecast
          against main, run and never written: a new lot has no work, so no conflict can exist),
          printed shares <met> with <lot> (forecast clean); still refused: a damaged lot or one
          whose scope cannot be read, a met lock file (exclusive: a lock file is never shared), a
          forecast that cannot run (forecast unknown: <reason>); after the start the new lot's own
          forecast is recorded (trigger start); the re-check after the start refuses only what still
          refuses (a lot that published meanwhile but has no worktree on disk yet has no work: the
          start goes on)
  start - the skills of the new worktree are synced for each agent folder that a detected host, the
          worktree or the main checkout asks for (no AGENTS.md, no prompt, no network),
          .claude/skills and the other folders each with the vendor remembered in the worktree, else
          in the main checkout (a folder remembering none takes another's, or the detected host's),
          and the contributor skills when the main checkout's manifest says so; in a linked worktree
          what the sync writes is excluded from git's lists, through the repository's shared exclude
          file. The start's notes say it, in text and --json (none when no folder asks): one for the
          folders synced (skills synced: <folders>), one for the dependencies not installed, whose
          skills are skipped (skills not installed, skipped (nothing removed): <names> - run npm
          install, then sync again), one for each folder left to the project because it is a link or
          committed (skills not synced: <folder> is a link|committed: the project keeps it, and
          lacks <names> here when a committed manifest lists skills the worktree does not hold), one
          for the entries of your own that stay (skills left as they are: <paths> (not installed by
          a sync)), and one when no model vendor is known for the station agents, with the sync of
          the main checkout that remembers one. An exclude file that cannot be written is one note
          (the synced files could not be excluded from git: <reason>) beside the others. A sync that
          fails is one note (skills not synced: <reason>) and never fails the start
  start - --overlap-ok accepts an overlap the start refuses, for an overlap that names its paths (a
          lot whose scope cannot be read stays refused; a damaged other lot whose scope reads is
          accepted, its damage recorded beside the go-ahead); it takes --by <who> --reason <text>,
          the same go-ahead as an effort below the class; each accepted overlap is a line of the lot
          folder's overlaps.jsonl (the other lot, the met pairs, who and why), printed by the start
          and its dry run (! overlaps <lot>: ...) and shown on the card's scope line as a warning;
          on an overlap the forecast cleared it is recorded all the same, printed --overlap-ok not
          needed: the forecast cleared <lot>; the re-check after the start refuses a held lot the
          go-ahead did not name
  start - the effort: the risk class of the brief's scope (high when an entry reaches the package's
          dialecte.risk.high list, the base's and the main checkout's together) sets the default
          (high, medium or low); on a terminal, without --json or --dry-run, the effort is asked
          with that default; an effort below the class (from --effort, the brief or the answer) is
          refused (exit 2, nothing written) without --by <who> --reason <text>, which are recorded
          on an effort line in risk.jsonl with the class's derived line, the start printing ! effort
          <e> below risk class <c> (by <who>: <reason>)
  --simulate - start a simulated lot that plays one of the scenarios (ready, question, person,
               two-questions, limit, failure, slow) under wait: no worktree, no branch, no registry
               entry; it never blocks a real lot
  brief - a working or ready real lot takes a new brief whose only changes are its public text (the
          summary, the issue, the reviewer sections, step titles and behaviours, and each lot's
          commit message, which titles its change request), each lot's paths and lots appended at
          the end; the lots never get shorter (an equal-length rewrite of entries owning no
          committed work passes, a move touching committed work is refused by the move rules below),
          and any other change is refused naming the field, nothing written; a change of a lot's
          paths or an appended lot is a move: signed by a person or the orchestrator (not
          lot-session nor a station), run from the main checkout, each moved path inside the
          effective scope (else lot scope --add first), and judged against the paths the lot's
          worktree committed since its lot base: a committed path keeps the entry that owns it (one
          in no entry goes only into the last existing entry, and an append waits until every
          committed path sits in an entry), a path not committed cannot move into or out of an entry
          owning committed work; a lot with no worktree, a missing one or no base branch refuses a
          move; the move prints moved <path>: entry <i> → entry <j>, placed <path>: entry <j>,
          removed <path> from entry <i>, and appended entry <k>: <message>, each counted from 1; the
          new brief passes the field checks of a rewrite (every start check but the scope coverage
          pair) and the start's public-text checks; it replaces the stored brief and a brief
          transition records the sha256 of the old and new brief, --by and --reason, the state and
          position kept; the same brief again answers already, nothing written; a simulated lot is
          refused; brief.json edited any other way reads as damage
  describe - renders the lot's change request from its records through the repository's
             change-request template (its host's path; with no host known, the first host template
             the tree holds): the title is the brief's first commit message (changed with lot
             brief), the body its summary and other commit messages, step titles and behaviours, the
             changelog fragments the lot adds (every part read from the lot's own base: its fork
             from the base branch, or for a lot started on another its parent's line, joined with
             the base branch when it merged it, so a lot on an open parent lists its own work only),
             tests.json (a part of another tree reads stale), review.jsonl (findings and how each
             closed, the verdicts by reviewer kind, never a name; a row value its writer never
             writes refused), the risk class and effort, the overlaps it accepted (the other lot by
             its index, and why), the issue it closes, and the author's checklist ticked from the
             records (the tests and docs boxes on the ci-ok job green at the head, read from the
             lot's ci.jsonl: unticked in the body lot land composes, ticked in the one lot approve
             sends); a missing record reads not recorded; a lot that changes package.json's version
             is refused when its title does not name the new version (read at the lot's own fork
             point: a lot started on an open release lot sets none), naming lot brief; the record
             text is checked first (a reference, a forbidden word, a plan entry id, a link or a path
             outside the tree refused, naming the word (a private list's word masked as (private))
             and the record); the open change request (landing.json's, else the branch's newest) is
             edited only when its title or body reads otherwise, a person's part after the kept
             marker kept (a body without that heading holding a person's text refused, never
             dropped); a damaged lot refused; --print prints and sends nothing; no change request
             yet prints the text and names lot land; --json { title, body, changeRequest, head, sent
             }
  describe - a worktree holding a change not committed (the shapes `lot land` refuses: staged,
             unstaged or untracked, a rename as its two paths) is refused first (exit 1), --print
             too, before the records are read: the line names the sorted paths and the way out,
             nothing sent
  describe - the brief's sections (the lot's reviewer sections, a heading and its markdown text
             each) render verbatim on every render of lot describe, lot land and lot approve: at the
             template's reviewer-sections marker, else just before the kept part, under headings at
             the level of the template heading above; a heading equal to a template heading, or a
             text line equal to the line the kept part starts at, refused; every send reads the
             change request again just before the host call, renders over that body and appends the
             hashes of the lines it sends above the kept heading to <lot folder>/sent-body.jsonl
             (per change request, never rewritten; a line that does not parse (a torn append)
             skipped wherever it sits; a row of another schema refuses, naming the file to remove)
             before the host call; a body holding above the kept heading a line neither recorded
             there nor in the new render is refused, nothing sent, naming its first three lines and
             their count (record them in the brief's sections or the record they belong to, move
             them under the kept heading, or remove them); a task box there reads unticked (the
             records decide it); a body no record covers is checked by its headings at the
             template's level and its unclosed blocks; a send refused after lot land's push says the
             head is pushed and the body not updated (or, just opened, its lines not recorded), and
             lot land again sends it; one refused after lot approve recorded its approval says it is
             not queued, and lot approve again queues it; the second read refuses a change request
             no longer open; describe resolves its lot as a writing verb, as a reader with --print
  describe - a title or body above the kept part naming a tier-map model or a recorded vendor or
             model is refused, as is an events file that cannot be read, nothing sent
  review - the private half of the lot's review: the lot's state and branch, its change request
           (landing.json's) with the head it is at, the head the lot landed and the worktree's HEAD,
           its checks (one line, ci <state> on <head12>: run <ids> · <n> checks[ · failing <names>][
           · pending <names>]), the brief's goal and steps (title, spec, behaviours), tests.json's
           tdd counts and gate run (a gate part of another tree says not run on this tree; then
           skipped <step>: <reason> (gate --<mode>) for each step the fast, full and release records
           of the committed tree skipped by dialecte.gate.skip) (a tests.json that does not read, or
           holds a field no writer writes, prints tests: tests.json cannot be read: <why>),
           decisions.md, every finding of the ledger with its text and state, the standard line, and
           what lot approve would refuse, every reason it gives, read by the same reader (or the
           approve command when it would approve); it writes only the checks it reads, to the lot
           folder's ci.jsonl (one line per read, pending and failing reads too; a refused host read
           writes nothing); then opens the change request's changed files in the browser (--no-open
           names the page only; an opener that fails is named, never an exit); a lot without a
           landing prints its private half and names lot land <id>, the host never asked; a landing
           that stopped before its change request was recorded (landing.json with a head and no
           number) names lot land <lot> again
  review --comments - the change request's line comments come back as findings of round <n> in the
    lot's findings ledger: a thread's first comment only (replies discuss it), each once
    (pulled-comments.jsonl records the comment and its finding; a second pull answers already), its
    severity from a leading blocking:, should-fix: or nit: (dropped from the text, kept when it is
    all the comment says), else should-fix, at its path:line (the path alone for a comment on the
    file), its lines joined into one; review.jsonl written again; private points stay off the change
    request: lot finding records them
  approve - a person's approval of the lot's change request: refused (exit 1, nothing approved,
            nothing queued) unless the lot is at work, the change request landing.json names is open
            at the head the lot landed and the worktree is at that head too (an unpushed commit
            refuses), its checks ran on that head and are green (a check run again counts by its
            newest run; a failing or pending check, or none yet, refuses) and hold the ci-ok job
            green (the suite's evidence: another green check never stands for it, and a host that
            reads no checks refuses with its reason), the lot's tests.json holds no failing test, no
            gate run that failed or did not finish on the committed tree, and reads (as lot land
            holds it; no gate part is asked for), its walk (read with the lot's state set aside, a
            ready lot's too) asks for no step station and holds no open run when its first station
            start carries the ordered mark, and no finding but a nit is open (open, or a fix still
            to verify), and its text renders over the live body, and a lot reopened after it landed
            has been reviewed again (refused, before the host is asked, while the lot reads
            reopened, until lot land lands it again; then when no approving reviewer round at or
            after the reopen round exists; then when the tree moved since that round and no lot
            verify or later round covers it); the checks it reads are written to the lot folder's
            ci.jsonl first, before its approval line and on a refusal too (a refused host read
            writes nothing), so a refusal after the read keeps that ci.jsonl line and approves
            nothing; a lot not at work, without a landing, or whose change request the host cannot
            find (or refuses to read) is refused before the read, nothing written; a closed change
            request is read, its checks kept in ci.jsonl, then refused; every reason is named at
            once (the text checked once a stacked lot's route stands; a checks read the host refuses
            named alone), for a lot at work the same reasons lot review's approve line prints; then
            appends { schema, at, by, reason?, number, head } to the lot folder's approvals.jsonl,
            which review.jsonl shows as a person's approve verdict with that head (a change request
            text rendered on another head, after a later commit or a rebase, leaves it out; the body
            names it by kind only, never the name; the orchestrator in any casing and spacing is
            recorded as orchestrator), renders the change request's text again from the records,
            makes a draft ready and queues it (the host's auto-merge or queue; a lot started with
            --on whose change request still merges into its parent's branch queues as a stack up to
            it through the host's stack merge, and only on a host with stacks once the parent's
            change request, read by the parent's branch, is queued (auto-merge on or in the host's
            queue), refused otherwise, nothing approved or queued (the checks read kept in
            ci.jsonl): approve the parent first, or land it again once the parent merged); the only
            verb that queues, lot land never does; a queue the host refuses after the up-front
            queue-kind check keeps the approval (exit 1) and the same approval run again answers
            already approved, writing nothing, and queues; --by orchestrator (in any casing and
            spacing) approves the cli's own lots only (the package named @dialecte/cli), every other
            package waits for a person (exit 2); a forbidden word in --by or --reason, or a --by
            holding what a public record never holds, refused (exit 2) before the host is asked; a
            lot without a landing names lot land <id>; the queued line names the queue the host
            answers for the change request's base (queued (<the host's word for its queue>)),
            nothing when the read is refused or the lot is stacked; a lot queued alone whose host
            offers neither auto-merge nor a queue is refused, nothing approved, sent or queued (the
            checks read kept in ci.jsonl), naming what to turn on (the queue kind read once, before
            the approval; a refused read refuses nothing); a landing that stopped before its change
            request was recorded (landing.json with a head and no number) names lot land <lot> again
  approve - a worktree holding a change not committed is refused first (exit 1), after the lot's
            state and before the host is asked or anything is recorded: the same check and line as
            `lot land`; `lot review` gives that one reason alone
  approve - a title or body above the kept part naming a tier-map model or a recorded vendor or
            model is refused, as is an events file that cannot be read, nothing sent
  design - a lot's design (design before code): --from <file> records it by the sha256 of its bytes,
           appending { schema, at, kind: recorded, file, hash, from } to the lot folder's
           design.jsonl and keeping its copy as design/<hash>.md (the copy rules once the source is
           gone); a file missing, empty, not UTF-8 or under a scratch root, the system's temporary
           folder, /tmp or /private/tmp (wiped there) is refused (exit 2), nothing written, and a
           file outside every git work tree is recorded (plans live there); without a worktree the
           lot is read at the base recorded at its start, a ! line saying so; --from-plan records
           the spec of the plan entry the lot carries out, refused when another lot or fix entry of
           its block names the same spec (write this lot's own design) or the lot carries out no
           entry with a spec; --approve --by <who> [--reason <text>] appends an approval of the last
           recorded hash with the need it was given against, refused when nothing is recorded or the
           source exists with other bytes (record it again), then unless a saved review passes
           exactly that hash: the reviews are the *.md files directly in the recorded file's folder
           (links followed; one unreadable, empty, not UTF-8 or under a scratch or temporary folder
           skipped; the design itself and a file of its hash left out) plus each --verdict <file>
           (repeatable, added to the folder, which is read whenever it exists; one unreadable,
           empty, not UTF-8, under a scratch or temporary folder, naming another hash or holding no
           Verdict: line refused), each read once; a review names a hash by a line Design: <12 to 64
           hex characters> (a prefix of the sha256) and says its verdict on its Verdict: lines
           (READY, alone or before notes, a stop or a dash; NOT READY; anything else unrecognized):
           start the file on line 1 with the Design:, Verdict: and Supersedes: lines, no title above
           and no blank line between them (at column 0, a list marker or bold allowed: these are the
           opening lines); every Verdict: line of the file and every Design: line with a hash
           counts, meaning a line whose first word is the key (marks and markup apart: indentation,
           quote, heading, list, table, task box, emphasis, tags, links), in a code fence or a
           comment too: lines that disagree read unrecognized and a fence left open reads
           unrecognized; a READY review, or one with no verdict, holding outside its opening lines a
           Verdict: line, or a Design: or Supersedes: line with a hash, is not read and blocks,
           samples included (write a sample without its colon: Verdict READY); the approval needs a
           READY review naming the hash and none naming it with another verdict, a superseded one
           apart (a READY of an earlier recorded hash never carries over: a review of the new bytes
           is needed); a READY review naming the hash supersedes an older review of it that does not
           pass by a line Supersedes: <12 to 64 hex characters>, counted only in the opening lines,
           a prefix of the sha256 of that file (shasum -a 256 <older review>) that fits exactly one
           of the files naming the hash: one line per file, and two files of the same bytes are
           never superseded (remove one copy); the line is only for a READY that answers such a
           review, a review that does not pass supersedes nothing, and each review is saved under a
           new name, never written over one; a review refused for its form, lines that disagree
           included (a fenced sample too), is superseded like any other that does not pass, by a
           Supersedes: line in a new READY file, no old file edited, moved or renamed; every refusal
           at once (exit 2, nothing written): no review naming it (the folder, the hash, the two
           lines to save as its first lines, --verdict and --waive named, then ! a READY review of
           an earlier revision and ! a review naming it without a Verdict: line), each review that
           does not pass it (its own line for a review not read, naming the line and the three lines
           of a new review, for lines that disagree and for an open fence), the folder gone with
           nothing named, more reviews than one line holds; the approved line records reviews: [{
           name, hash }] and each review passing it is copied whole as design-reviews/<sha256>.md
           from the bytes checked, before the line; a review edited after the approval changes
           nothing; --waive --by <who> --reason <text> appends a waiver with the current need,
           refused on a lot that needs no design and has none recorded; both refused from the lot's
           own worktree or its review throwaway (approve from the main checkout), and on a --by or
           --reason holding a forbidden word or a --by holding what a public record never holds
           (exit 2); both refused when git cannot read the package.json of the lot's base (exit 2,
           nothing written), naming the read: lot design: the shared areas of the base cannot be
           read: <read>; nothing written (never approved or waived against fewer areas); the
           orchestrator in any casing is recorded as orchestrator; a lot no longer at work is
           refused (exit 1); without an option it prints design <state>[ by <kind>][ · <reasons>],
           while not approved the verdict line of the folder's reviews (verdict READY in <names>,
           verdict missing: ... with its ! hints, verdict <verdict> in <name> for each review that
           does not pass, or the folder gone), and the next command; when git cannot read the
           package.json of the lot's base it prints the standing of the views' areas, then the
           shared areas of the base cannot be read: <read> in place of the recorded-base ! line (not
           in --json); --from prints the same verdict line after recording; --json { schema: 1,
           design: { required, reasons, state, by, uncovered }, verdict } under
           lot-design.schema.json (by the kind, never a name; verdict { state:
           ready|missing|blocked, files } while not approved, else null)
  design - the need, computed by every reader and never stored: required when a scope entry (or a
           path) lies in a dialecte.risk.high area or is broader than one, or the lot carries out a
           plan entry of kind lot; an approval or a waiver holds only for the need it was given
           against (a reason of a new kind or glob reads unapproved or missing again); a recorded
           design gates the lot whatever its need, and a covering waiver lets it go on whatever its
           need; states approved, waived, unapproved (shown not approved), stale (shown stale since
           its approval: the source edited after its approval), missing, not-required (shown not
           required); lot start and its dry run print design required (<reasons>) or design not
           required, lot forecast and lot status the state line, the hand-over card a design line
           (passed or a warning, never failed), review.jsonl a design row and the change request
           body Design: <state> by <kind>
  design - the gate: while a lot's required design is missing, unapproved or stale, tdd red in its
           own worktree refuses (exit 2, nothing run), gate --hook's design step fails a commit of
           the lot's branch, from any worktree, holding a production path (after the scope step,
           before every other, whatever dialecte.gate.hook declares; a refused design recorded in
           the lot's events; a commit of tests or docs only passes; a first or merge commit and a
           review throwaway on <lot branch>-round-<n> skip it; a branch no lot names gives no line),
           lot land refuses after its rebase (nothing pushed), handover write refuses a store lot
           (nothing written), lot approve and lot review name design <state> and its route among
           their reasons and the card's design line, read at the card's worktree, fails (handover
           run refuses); each reads the shared areas of the lot base its run resolved, through git,
           over the scope, the change's paths since that base and the staged or landed ones; a
           refusing path without the lot's worktree refuses; lot land records the base's shared
           areas again after its rebase
  land - a lot started with --on lands as a stack: its change request is based on the parent's
         branch, its body's depends-on part names the parent's change request (a parent without one
         is refused: land it first); the host's stacks are probed once: with them, the change
         request is linked on the parent's; without, a note says why; it is never queued (lot
         approve queues it); before each landing it is rebased onto the parent branch's newest tip
         (the local branch or origin's) when it does not hold it, from its fork point (git
         merge-base --fork-point: only its own commits move, whatever the parent's amend or rebase;
         a lot that merged the base branch forks at the join of the lines it holds, a commit no ref
         names, so the base's commits are never its own, and lines that do not merge clean refuse,
         naming the ways out, except a merged parent's landed tip the lot holds against the base,
         where the base's content wins; a parent that may have landed though git alone cannot prove
         it refuses naming how to record its landing); once the parent merged (its landing state: a
         merge, a squash read offline, or its change request merged; never the registry's committed
         alone, which a hand-over run writes before anything reaches the base), the parent's landed
         fact is recorded and the child is rebased with git rebase --onto origin/<base> <fork
         point>, only its own commits moved, and its change request retargeted to the base when the
         host did not; when the host already rewrote its branch on origin (a native stack), it
         follows that rewrite (local commits beyond its last push rebased onto it, that head the
         lease); a lot that holds a merge is merged, never rebased: its parent's newest tip merged
         into it, a merged parent's commits kept and origin/<base> merged into it when behind, the
         host's rewrite merged into it when the lot holds commits beyond the head it last pushed
         (else it is reset onto the rewrite); a conflict names its files, the rebase or merge
         undone, nothing pushed, exit 2 (an undo that fails names the step to run by hand; a lot
         whose shape git cannot read is refused the same way)
  land - a worktree holding a change not committed (staged, unstaged or untracked, as git status
         lists it: each untracked file on its own, a rename as its two paths, a file outside the
         lot's scope too; an ignored file and the lot declaration are not listed) is refused first
         (exit 1), before any other check or write (a stale landed fact is not moved aside, a lot
         already merged is not read, a branch the worktree is not on is not checked): the line names
         the sorted paths and the way out (commit them through the hook, or remove them, then lot
         land again), nothing written or pushed
  land - a worktree git cannot read (a folder that is no checkout any more) is refused with its own
         line, the uncommitted changes unknown, nothing pushed; `lot describe` and `lot approve` run
         the same check
  land - the lot lands through its change request: its committed HEAD, rebased onto origin/<base>
         when behind, or, for a lot that holds a merge, origin/<base> merged into it (a conflict
         undone and named, nothing pushed), an undo that fails named with the step to run by hand
         (exit 2), a conflict line naming the route of the lot's shape (a linear lot is rebased by
         hand, resolving in its own commits, then dialecte tdd green and land again, never merged; a
         lot that holds a merge merges origin/<base> again and its review checks the merge's own
         delta), a lot whose shape git cannot read refused (nothing pushed), pushed with a lease as
         exactly the head the landing judged (a commit made on the branch while it runs is refused,
         nothing pushed, the commit kept: lot land again judges it), its title and body rendered
         from the lot's records through the repository's change-request template (its host's path)
         on the moved head before the push (as lot describe renders them; records that do not
         render, or a base branch origin does not hold, push nothing), its change request opened
         with them as a draft or reused (edited when its title or body reads otherwise, a person's
         part after the kept marker kept), never queued: CI runs on every push and lot approve, a
         person's step, queues it; a reused change request queued or ready whose head to push no
         person approved (approvals.jsonl) is taken back out of the queue before the push (the
         host's auto-merge turned off; a draft again), since an approval is for one head: a rebase
         or a merge that only moves the sha takes it out too, and every landing checks, so one
         stopped after its push heals on the next (a refusal there pushes nothing); --draft, from
         when lot land queued, is refused (exit 2) naming the change; the landing (number, url,
         branch, pushed tip) recorded in <lot folder>/landing.json (a lot reopened since it landed
         then gets a ready transition appended, so it reads ready again); a lot already merged (its
         change request merged, or its tip or its work in origin/<base>: a squash read offline) is
         committed: its landed fact written in <lot folder>/landed.json, its hand-over entry
         committed, the commits made since named (they land in a new lot), the close line printed
         (for a lot kept on purpose, its keep and its lot unkeep instead: no line names lot close,
         and the line after an opened change request asks to land it again once merged), nothing
         pushed; a branch with no commit beyond origin's base is refused before any push; the
         committed HEAD is forecast against origin/<base> just fetched (git merge-tree, before any
         entry, move or push): a conflict refuses naming its files and ranges, a forecast that
         cannot run refuses (fails closed), a lot on an open parent is not compared; the lot's
         forecast against every other open lot is recorded (trigger land) and each pair it does not
         clear printed (! <lot>: <why>), for information only; the pushed head is kept in
         landing.json at once, so a change request the host refused to open does not make the next
         push one outside lot land, and its line says the branch is pushed and lot land <lot> again
         finishes the landing; the repository's host, which never prompts
  land - before anything is written (after the committed-entry check, before the stack move, the
         forecast and any entry), the lot's committed work (its lot base to HEAD) must lie inside
         its effective scope, as gate --hook's scope step holds it: a path outside refuses (exit 1)
         naming every such path and the lot scope <lot> --add ... --by <who> line to run from the
         main checkout (a person or the orchestrator signs it), no entry, no move, nothing pushed,
         no change request; a lot base that cannot be read refuses
  land - then, still before anything is written, the lot's tests.json is held: a failing test on
         record refuses (exit 1, no entry, no move, nothing pushed, no change request) whatever tree
         it was seen on, naming each failing key and its cases, the gate mode and head that saw it,
         this tree or another, and the run that clears it (dialecte gate --<mode>, or --release;
         --release alone for a failure no file names; dialecte tdd green for a red tdd case); a
         tests.json that does not read, or holds a field its writers never write so, refuses the
         same way (fails closed); a gate run of the committed tree that failed or did not finish
         refuses too, naming the step (or saying the run is unfinished), the package and the command
         (dialecte gate --<kind>, with --no-reuse after a failure); a pass of another tree, or no
         tests.json, lands as before (CI tests the pushed head); the failures are the gate part's
         ledger, folded in the order of the repository's gate sequence (each record's number, never
         its time): a failure stays until a run numbered after it ran its key, or a passed step
         selecting every test covers its project, and nothing in that run failed it, or a
         whole-suite pass (every test step selecting every test and skipping no file: gate --full,
         or gate --release whose scoped steps select against the empty tree); a reused run speaks
         for its tree and for the run it replays: it clears a failure seen on another tree, or seen
         before the run it replays, never one seen on its tree after that run; a run that tested
         nothing, a run numbered before the part's last and a commit hook's run change nothing; a
         test file the committed HEAD no longer holds stops counting
  land - then the walk of a lot whose first station start carries the ordered mark (a start the
         walk's order accepted) is held: a walk that still asks for a step station (test-writer,
         test-reviewer, implementer) or holds an open run, or still asks a step-level check (tdd
         green after a revision of an implemented step, tdd red, an implementer claim's check)
         refuses (exit 1, no entry, no move, nothing pushed, no change request), naming the station
         or the check, its step and the walk's why; a lot whose first start has no mark (started
         before the check), a simulated lot, a hand-over lot and a lot whose checks the walk cannot
         read land as before
  land - between the scope hold and the tests.json hold, the lot's commits since its lot base: a
         trailer, an author or a committer naming a coding-agent host (its signatures in the host
         table), or a forbidden word or reference in a message, refuses (exit 1, no entry, no move,
         nothing pushed) naming the commit, the field and the value (a private list's word masked as
         (private)), with the way to reword it; these commit holds, and the model-name hold of the
         commit messages, run again on the commits each merge or rebase of the landing writes (a
         merge's own commit, a rebase's replayed commits): a refusal undoes every move (git reset
         --keep to the head the landing started from), nothing pushed (a reset that fails names the
         head to reset to by hand, exit 2)
  land - the lot's commit messages, then its `changes/` entries, are held before the tests.json hold
         (after the commit-trailer hold), and the rendered title and body above the kept part after
         the entry and the moves, before the push: a tier-map model or a vendor or model recorded on
         the lot's stations refuses (exit 1, nothing pushed), naming where and the name; an events
         file that cannot be read refuses the same way
  status - the state derived from the lot records (working, input-required, ready, committed,
           canceled, failed), the worktree and link checks (a closed lot whose worktree is gone
           reads removed, no warning; an open one's reads worktree missing), and the exact next
           command (and an also: line); a working, input-required or ready lot adds, right after the
           station line, a session line (session: <n> steps, <r> review rounds (renew at <s> / <r>)
           · tokens <n/a|total>, or the due and renew-recorded forms; none for a closed or failed
           lot, which reads session null) in its own slot (the five lines stay five, plus this one)
           and --json adds session { started, steps, rounds, stations, tokens, budget, due, renew,
           running } (null when no line); a working real lot adds a station line (station <what> ·
           round <r>/<cap> · effort <level>), the next station walked from its station events and
           checks (step events, else the worktree's tdd ledger and gate records), its next is that
           station's command and also keeps the manual line, which lot start prints as its next too;
           the manual line depends on the repository's landing flow: lot land <name> in a CI-first
           repository, handover write in any other; a CI-first lot's stations close with an
           independent review after the last edit (a lot whose worktree cli writes no step events
           keeps the fast gate too, in either order), then lot land <name> (station lot land
           (<why>)), never gate --full nor contrib; a ready lot landed through its change request
           then names, first match: the design's route while its design does not stand (read as lot
           approve reads it), commit through the hook then land on a change not committed (tracked
           or untracked, even beside a head that moved), lot land <name> when the worktree is off
           the landed head, start a test-writer (an implementer for a production-only fix) with
           --reopen on a failing ci.jsonl read of that head, naming the failing checks, lot review
           <name> --no-open when none is green or failing yet, lot approve <name> --by <who> when
           ci-ok is green and not approved at that head, else lot land <name>; a ready CI-first lot
           whose landing stopped before its change request was recorded names lot land <name>;
           --json adds station and rounds (review, cap, beyondCap, independent) and effort { level,
           source, riskClass, below } (source risk-line for an effort recorded by lot risk; an
           effort below its risk class adds a ! effort <e> below risk class <c> line, ending (by
           <who>: <reason>) or (no go-ahead recorded)); --json adds forecast { main, pairs }: the
           newest main line of forecast.jsonl and, per other open lot, the newer of its own line
           against that lot and that lot's line against it (files only); a lot whose records do not
           hold reads damaged with its reason and next: lot stop (exit 6); a lot git reads merged
           (its tip or its work in origin/<base>, a squash included) shows committed, nothing
           written; --json adds reopened { at, reason, number, head, round } while a lot reads
           reopened (absent otherwise), and the state line then ends (reopened: <why>); --json adds
           kept: { reason, by, at } for a lot kept on purpose ({ unreadable: <n> } or {
           unreadableFile: <code> } for a keep.jsonl that cannot be trusted, read kept), else null,
           the text unchanged; a ready landing lot kept on purpose names no lot close in also; a
           land that moved the tree leaves approve waiting for ci-ok green on the new head; writes
           nothing; exit 2 for an unknown or ambiguous id
  prime - the brief of a fresh driving session, read-only: the lot's state, worktree and branch, the
          station the walk names with its attempt, next and also, the open questions and findings,
          the effective scope, what the last session did (the last 40 entries), the session line
          (steps and review rounds driven, renew due), a warning when the worktree changed since the
          last station or check handed it over (or cannot be read), the hand-off of the last ended
          station that left one (station, time, summary, what is left; the stations ended since
          without one; --json handoff, absent when none; a stream that cannot be read is one ! line,
          exit 0), the lot folder files to read, and the command to run then (lot session <id>
          start; while a station runs, its end command); --json is the same as a document; exit 0
          for any lot whose records hold, 2 for a usage error or an unknown id, 6 for a damaged lot
  session - `lot session <id> start [--host <agent>] [--json]` records the start of a driving
            session: one lot.session-started event (by cli) naming the hosts, `--host <agent>` alone
            (an agent of the host table), else the hosts detected from the process markers of the
            environment (none when none is set; a starter that is not the session itself, such as an
            orchestrator or a runner, passes --host, since detection reads its own process); the
            same start with no event since and the same hosts answers already started, nothing
            written; prints the line (<lot> session started <at> (host <hosts|unknown>) · budget <s>
            steps / <r> review rounds) then next: the lot status next; --json { lot, session: { at,
            hosts }, written, next } under lot-session.schema.json; refused at once (exit 2, nothing
            written) for usage, a damaged lot, a committed, canceled or failed lot, an unknown host,
            and a station of the lot running (it names the open station, its run and the end command
            to run from the lot's worktree: a session starts between stations); exit 1 when the
            event cannot be written; runs anywhere
  renew - `lot renew <id> [--reason <text>] [--force] [--json]` records that the driving session is
          due to renew, from the lot's worktree: one lot.renew-due event { reason, due, steps,
          rounds, forced, partial, running }, reason the --reason text (one line, at most 200
          characters) else budget; due by steps or review rounds at the budget, or earlier with
          --reason; the renewal already recorded in this session answers already recorded, nothing
          written; prints <lot> renew due (<reason>) · <s> step(s), <r> review round(s) then next:
          lot prime <id>; --json { lot, renew, written, next } under lot-renew.schema.json; refused
          at once (exit 2, nothing written) for usage, a damaged lot, a closed lot, not due and no
          --reason, a bad --reason, and, unless --force, a station of the lot running (its end
          command) or a worktree changed since the last station or check handed it over (or one that
          cannot be read); --force records the renewal over those two, marking forced and partial;
          exit 1 when the event cannot be written
  forecast - the conflict forecast of a lot's work (its worktree's HEAD plus its uncommitted work,
             as one snapshot commit made on a copy of its index with a fixed identity and date; the
             worktree's index, refs and files never written, ignored files left out) against main
             (origin/<base> as last fetched, never fetched here) and against every other open lot of
             its store, each by git merge-tree --write-tree, without a checkout: clean, conflict
             (each path with its kind, content with the line ranges between the markers), exclusive
             (every conflicted path a lock file) or unknown with its reason (git older than 2.38, a
             damaged lot, worktree of <lot> missing, <ref> does not resolve, snapshot of <lot>
             failed, merge-tree failed, forecast of <lot> over 20 s: each git step is limited to 20
             seconds); each line also lists the files both sides changed (shares); a path that
             conflicts against main for either lot is shown once, on the main line; the verdict is
             the worst line (unknown > conflict > exclusive > clean); default lot: the one whose
             worktree holds the current folder; --against <lot> compares with main and that lot
             only; appends the run to the lot folder's forecast.jsonl (one line per comparison, one
             write, each line at most 4,096 bytes: 10 shared paths, 10 conflict paths, 3 ranges per
             path, the rest counted in moreShared and more) and a forecast event (its trigger:
             start, scope, gate, forecast or land, the verbs that record a run); a pair whose lots
             both change a lock file reads exclusive even when it merges clean; a gate --fast or
             --full run in a lot's worktree forecasts the lot as its last step and prints forecast:
             <verdict> with one ! <against>: <why> line per comparison it does not clear (a warning
             only: the gate's verdict and exit never change); the card shows a conflicts line on a
             conflict or an unknown, a pair seen from either lot (the newer line wins), and its
             scope line names each open lot it shares entries with (forecast <verdict>, <age>);
             --json { lot, verdict, lines }; exit 0 clean, 1 a conflict or an exclusive path (or the
             run could not be written), 3 unknown, 2 usage, an unknown id, a damaged, closed or
             simulated lot, or --against the lot itself or a lot of another store; a clean forecast
             does not promise a semantic merge, three lots landing together, or work not written
             yet; an other open lot that was pushed and that git reads merged on origin/<base>,
             never closed, is not compared: ! <lot>: merged on <base> at <tip>, not settled yet: it
             holds nothing (lot close <lot> settles it), the host never asked, nothing written
  risk - reads the lot folder's (or hand-over folder's) risk.jsonl and the worktree's diff against
         the lot's base, writing nothing: the risk class derived now with its reasons (high: a
         changed file in the package's dialecte.risk.high list, the base's, the main checkout's, the
         worktree's and the lot's base snapshot together, an added destructive call or git argument
         on a line that is not a comment alone, a runtime package (one with an exports map) whose
         API index changed or whose export source changed against the base without its index; light:
         docs, a version bump, or at most 40 changed lines in at most 3 files; medium otherwise; a
         declared reason reads <file>: declared [<glob>]), the effort recorded, the cap of review
         rounds, a ! line when the effort is below the class, ending (by <who>: <reason>) or (no
         go-ahead recorded); a derivation that cannot run (no commit to compare to) falls back to
         the last derived line, else class unknown, and ends with ! risk class not derived:
         <reason>, exit 0; --json the same as one object, under a versioned JSON schema
         (lot-risk.schema.json, version 1); exit 2 for usage, an unknown id or a damaged store lot
         (lot risk: <name> damaged: <reason>)
  risk --effort - appends one effort line { schema, kind: effort, at, effort, class?, by, reason? }
    to risk.jsonl (the last line wins); the same effort, class and reason as the last line answers
    already, nothing written; an effort below the class needs --reason; a class that cannot be
    derived now (package.json or the base cannot be read, no work tree) counts as high, so low and
    medium need --reason, and the refusal says why; --by is required; --json is refused here;
    refused (exit 2, nothing written) for usage, below without --reason, a forbidden word, a damaged
    store lot, or a lot that is committed, canceled or failed; exit 1 when the line cannot be
    written
  risk --effort - an effort raising the cap of review rounds is a person's signature in a store
    lot's folder (from the main checkout of the lot's repository, never an orchestrator, a lot
    session or a station); a lowering is not
  wait - returns the status as soon as the lot needs someone (exit 0 ready or committed, 1 failed or
         canceled, 3 input-required, 4 a limit) or --timeout is reached (5); a damaged lot at once
         (6); a real lot is read every second and nothing written, a simulated lot is played to its
         next blocking point, and answered at once when nothing is left to play (5 while it works)
  answer - records the answer to an open question once (the same answer again: already); a person
           question needs --by <who>; a damaged lot takes none (exit 2); runs the onAnswered hooks;
           --json prints { schema, recorded, next, also, status }, the wait line as next and the
           status of the lot unmodified nested as status; next: lot wait
  result - never blocks, writes nothing: a ready or committed lot gives its hand-over (card, show
           and run lines), worktree, branch and answered questions; failed or canceled the last
           reason (exit 1); input-required the open questions (3); working exit 5; damaged exit 6
  stop - ends the lot: refused once committed; a pending hand-over is abandoned first (refused while
         its run is in progress), then a canceled transition with the reason and --by (caller
         without it); already canceled exits 0 writing nothing; moves no worktree and deletes
         nothing; a damaged lot has its folder moved to <git common folder>/dialecte-lots-aside/
         with a stopped.json (refused while a live run marker holds it), its index kept claimed; a
         damaged lot kept on purpose is refused, nothing moved, naming its lot unkeep first; a kept
         lot stopped stays kept (canceled and kept: its items stay); a lot damaged after the stop
         answers damaged (exit 6), a lot gone answers no lot (exit 2), the stop's lines first in the
         text form
  scope - changes a started lot's scope on the record, its brief left as published; --by and
          --reason are required on every call; --drop removes scope entries (an entry, or a folder
          and the entries inside it), --add widens the scope (a path inside a held entry is recorded
          as its own entry; only an equal entry answers already holds, nothing written, exit 0);
          --drop and --add may come in one call to narrow a folder to files: one append, the drop
          line first; a drop is refused for a path that is no entry or lies inside a wider one, a
          worktree that cannot be read, a drop leaving the lot no scope, or a file the lot changed
          in its worktree or committed since its lot base inside a dropped entry that no entry left
          covers (an equal entry, a literal folder holding it, or a glob matching it; the call's
          adds count), or a lot base that cannot be read; an add is refused when a path is no valid
          scope entry, or when it meets another open lot's scope and that lot still holds it: the
          lot's work is forecast against it (trigger scope, recorded only once the add stands) and a
          clean pair adds with no overlap record; a forecast conflict (its files and ranges), a met
          lock file, a forecast that cannot run, or a damaged or unreadable lot refuse, unless
          --overlap-ok accepts an overlap that names its paths (a damaged lot whose scope reads too,
          its damage recorded) (recorded in overlaps.jsonl before the add with the other lot, the
          met pairs, --by and --reason, undone with a taken-back add; a lot whose scope cannot be
          read stays refused; --overlap-ok without --add is refused); a call whose lines would pass
          the line limit is refused; an add a lot started or widened meanwhile meets is taken back
          by an undo line, the entries a drop of the same call removed put back (exit 2), a
          take-back that would pass the line limit refusing the call first (exit 2), a take-back
          that cannot be written exiting 1 naming the paths and that lot; each change is one line of
          scope-changes.jsonl ({ schema, at, op, paths, by?, reason? }) and a scope.changed event;
          the effective scope (the brief's with the changes) is what the overlap guard, lot status
          and the card read; a damaged, simulated, committed, canceled or failed lot, a forbidden
          word and a change line that does not read are refused (exit 2), nothing written; a line
          that cannot be written exits 1; an added path meeting a lot that merged on the host but
          was never closed settles that lot first, as lot start does (settled <lot>: …), and the add
          goes on
  settings - a lot pins the hashes of its settings at its start; a policy changed mid-lot refuses
             the next station start until lot settings <id> --repin, signed by a person from the
             main checkout; with both settings record files deleted, the next station start pins
             again
  settings [--json] - the read prints each record of the repository half with its hashes, and each
    record of the personal half only as changed or same, never a hash; a record that does not read
    in the repository half refuses it
  settings --repin - refused (exit 2, nothing written) on a simulated lot, a lot closed to it, a lot
    without its worktree, while the worktree's settings are refused, while a line of the repository
    records does not read, for a --reason holding a forbidden word or making a record line over
    4,096 bytes, and for a --by that is not a person's signature from the main checkout
  keep - keeps a lot's items on purpose (its worktree, review throwaways and branches stay after it
         is committed or canceled): appends { schema, at, op: keep, by, reason } to the lot folder's
         keep.jsonl and a keep.changed event, in any state, damaged included; --by and --reason
         required, one line each, the reason at most 200 characters, orchestrator in any casing
         recorded orchestrator; a forbidden word, a path, a link, a reference or a plan entry id
         refused (exit 2, nothing written); the reason it is kept with already answers kept already,
         nothing written (another reason appends: the history stays); a keep.jsonl with a line that
         does not read, or that cannot be read, is refused naming it (repair it by hand); an event
         that cannot be written is one printed line, never an exit; prints <name> kept by decision:
         <why>; --json { schema: 1, lot, kept, written, next } under lot-keep-decision.schema.json;
         a keep never changes the lot's state, its scope's hold or any guard
  unkeep - releases a kept lot: appends { schema, at, op: unkeep, by, reason } and a keep.changed
           event, under the rules of keep; refused (exit 2, nothing written) from the lot's own
           worktree or one of its review throwaways (-round-<n>, -verify): a lot's own session
           cannot release what a person kept; a lot not kept answers not kept, nothing written;
           prints <name> no longer kept and, for a committed or canceled lot whose worktree or
           branch is left, next: lot prune <name>
  station - appends one station event (by: host) to the lot's events.jsonl, never rewriting a line:
            start answers its run and the end command (a judging station's names its words:
            test-reviewer --verdict <approve|back>, reviewer --verdict <approve|fix-then-repass>,
            independent-reviewer --verdict <approve|fix-then-repass>); an end names its run; it
            takes its start's step, round and attempt and names none; another station's run is
            refused; a run ended again answers already (the same end) or is refused (other fields),
            nothing written; --event <id> again answers the first event (already) or is refused when
            its fields differ (fields compared as completed from the start); start is refused on a
            committed, canceled or failed lot, end is accepted in every state, but an end is refused
            (exit 2, nothing written) for a word outside its station's row (test-writer
            approve|fixed|answered; implementer approve|fixed|answered|back; implementer-strong
            approve|fixed|answered|back; test-reviewer approve|back; reviewer
            approve|fix-then-repass; independent-reviewer approve|fix-then-repass; fixer
            fixed|disagreed; adjudicator answered, each row also taking failed or limit to run the
            station again), for a judging station (test-reviewer, reviewer, independent-reviewer)
            without a word and without a non-zero --exit, and for a word other than failed or limit
            with a non-zero --exit (a failed run carries no verdict); a simulated lot writes
            simulated: true; text fields refuse control, line-break and direction characters,
            vendor, model, tier, effort and session at most 80 characters, step, round and attempt
            1-999, tokens, runs and duration non-negative, at most 50 skills (hash: sha256 of the
            path or of the synced <folder>/<name>/SKILL.md, else null), a verdict of approve, back,
            fix-then-repass, fixed, disagreed, answered, failed, limit; a line over 4,096 bytes is
            refused; --from takes the same fields plus phase (start|end) as one JSON object, unknown
            keys refused, every fault at once; the runner field of an event (the session, agent and
            process start of the run, and on an end the source of its verdict, what readers of the
            relay sent and how exact the tokens are) is written by the runner, in process, never
            from words or a --from file (refused, naming it), and a test driving a judging station
            uses attestedStation; a start or an end waits up to 10 s for another one on the lot
            (station.lock in the lot's folder, held while it reads, decides and appends), then is
            refused (exit 1, nothing written): the stations of <lot> are locked by process <pid>
            (started <time>): wait for it or stop it, then run this again (a holder with no recorded
            start time: the same refusal names the lock file to remove); --json { recorded:
            new|already, run, next }
  --by - one line, not empty, checked before the lot is read (answer and stop)
  station start reviewer|fixer|adjudicator - --round <n> is required and checked (exit 2, nothing
    written): the current round (a reviewer the highest snapshot round, a fixer or adjudicator the
    highest reviewed round after a completed reviewer run of it), not run already (a failed or limit
    run restarts while the round has no completed run of the station), an adjudicator only after the
    fixer's disagreement, within the cap or its go-ahead (the independent review's rounds allowed,
    and one reopen round per reopen); a repeated --event answers its first event; an end is refused
    for a missing --run, a run of another station, a step, round or attempt given at an end, a word
    outside its row, a judging station's missing word or a word with a non-zero exit
  station start - follows the walk, the station lot status names next: a start of another station,
    or of a step station (test-writer, test-reviewer, implementer) without the walk's --step, or of
    a round station without its --round, is refused (exit 2, nothing written), naming the walk's
    next station with its step or round and its why, and for a test-reviewer or reviewer the line a
    person runs to skip it (lot station <lot> skip <station> --step|--round <n> --by <who> --reason
    <why>, from the main checkout); while a station runs every start is refused naming its end line,
    but the retry of a running non-edit station; a test-writer --step <n> of a brief step always
    starts (the revise route re-walks that step); while a check is next only the station that
    repairs it starts (tdd red: the step's test-writer; the step's claim (tdd green, and the fast
    gate in records mode): the step's implementer or test-writer, and while the check is a step's
    tdd green also the implementer of a later brief step (--step m above that step, once that
    implementer ended (not back, exit 0) the walk asks tdd green for its step, and a passing whole
    tdd green that proves its claim also closes the earlier step; the later implementer is admitted
    only when every brief step between is done and the walk names that step's implementer (or the
    step is done), and the station the walk names for the lowest later step not done (its
    test-reviewer too) is admitted; else the refusal adds <station> --step m waits for step k, not
    done yet: <the command the walk asks for step k> (a test-writer's followed by: then dialecte tdd
    red before any other station)); a round's claim: its fixer, or an implementer or test-writer of
    a brief step; the independent fixer's claim and a closing check: an edit station) and the line
    names the check and its command; while a snapshot is next only a test-writer re-entry starts and
    the line names lot snapshot; implementer-strong is the walk's implementer; a name outside the
    walk's seven stations, a simulated lot, a --reopen start and a walk with no station to compare
    (a question, an answer, a hand-over, land, none, unknown) are not checked; the lot state, round,
    running-edit and kind refusals come first; a start the check accepts is written with ordered:
    true, a field no request sets (a --from file holding ordered is refused, naming it)
  station skip - a person's signature (from the main checkout of the lot's repository; never an
    orchestrator, a lot session or a station) on the skip of the walk's next test-reviewer (--step
    <n>) or reviewer (--round <n>): appends { schema, at, station, step|round, by, reason }
    (station-skip.schema.json) to the lot folder's station-skips.jsonl and writes no station event;
    the walk reads it as that station's approving end (an end with no start event, after a check or
    start of the same time; --run skip-<n> names no run), and lot status, lot report and the
    hand-over card print skipped <station> step|round <n> (by <who>: <reason>); refused (exit 2,
    nothing written) for any other station (an edit station, the adjudicator, the independent
    reviewer), a station or a step or round that is not the walk's next now, its open run, and a
    --reason missing, on two lines, over 200 characters or holding a forbidden word, a path, a link
    or a reference
  station end --handoff - leaves a note about the lot for the next session, from a JSON object file
    holding summary and left only (left: a list of { text, at? }, empty when nothing is left): the
    record is appended to refs/atelier/lots/<lot id in lower case> in the lot's repository, under
    the station's name, after every check of the end and before its event; a text holds no path or
    link, reference, forbidden word or plan entry id of the lot (a path goes in left[].at); a
    refused note ends nothing (exit 2), a record that cannot be written leaves the station open
    (exit 1): run the same command again; the same end again writes no second record (hand-off:
    already), other words supersede it (hand-off: replaced), a run ended without a note takes one
    later; refused for a start, beside --from, for a simulated lot and for a lot whose id cannot
    name a record stream; --json adds handoff: recorded|already|replaced
  station start - also refused (exit 2, nothing written), last of its checks, while the settings of
    the lot's worktree are refused, while the policy differs from the one the lot is pinned under,
    or while the repository's settings records hold no pin or a line that does not read; lot
    settings <id> --repin is the way out for a changed policy or a missing pin. A simulated lot, a
    lot without its worktree and a station end read none
  station start - refused (exit 2, nothing written) while an edit station of the lot (test-writer,
    implementer, fixer) is open, the walk's running start: the line names it and its end, dialecte
    lot station <lot> end <station> --run <run>; the lot state's refusals, a round refusal and a
    repeated --event answer come first; an end is refused for a missing --run, a run of another
    station, a step, round or attempt given at an end, a word outside its row, a judging station's
    missing word or a word with a non-zero exit
  station start - refused (exit 2, nothing written) while uncommitted test code or production
    changed after the last station end (its stateTree against the tree now), outside any station;
    markdown outside test code is free, deletions are not counted, and a file is not counted while
    it holds what an unbroken chain of the gate's own generator runs (dialecte gate --fast, --full
    or --hook, a review throwaway's runs not counted) made of its content at that end: a station
    that writes every listed kind (test-writer test code, implementer and implementer-strong
    production, fixer both) prints the files and the route to make the change inside itself; any
    other start prints the files, the route (undo each change, start again) and, per kind, the
    station that writes it, when the walk next names it (before the first snapshot test-writer or
    implementer, after it the fixer); a merge or rebase in progress is refused (finish and commit it
    first); a lot with no end yet is not checked, silently; when the last end recorded no tree or
    git no longer holds it, or a line of events.jsonl cannot be read and nothing is listed, the
    start goes on with one line, ! lot station: not checked: ..., naming why, and its event records
    that reason (unchecked, also under --json, with the printed lines as uncheckedLines; no request
    sets it); a judging start, and a start that reopens the lot, records the fingerprints of what
    the lot changes against its base (change, and tests for its test code alone), read last: one
    that cannot read them is refused; a read the start checks need that fails (git, package.json,
    the lot's records) refuses the start (exit 2, nothing written), naming the read and the route;
    the open edit station's refusal comes first. A generate script changed, run by a gate and put
    back leaves its output accepted (the refusal catches slips, not intent; the output shows in the
    reviewed diff)
  station start - also refused (exit 2, nothing written), after every other refusal of its checks,
    while the skills or station agents in the lot's worktree are out of sync with this cli and a
    sync would clear it: a shipped skill not installed, stale or gone from the disk, an agent's
    folder holding no skills, a station agent missing or stale, or no model vendor known for the
    station agents. The line: lot station start: the skills in <worktree> are not in sync with this
    cli: <faults>; nothing started; run cd <worktree> && node <cli> skills sync --agent <targets>
    --no-agents-file [--contributing] [--vendor <id>], then start again (where the folders remember
    two vendors, one such sync per vendor, joined by &&); the faults are joined by ; in the order of
    the folders, and the vendor ids stand as <anthropic|openai|google|microsoft> when the command
    needs one and none is known. An entry of your own, a folder reached through a link, one HEAD
    holds and a simulated lot never refuse. When the skills cannot be judged (two packages ship one
    skill, a skills manifest of the main checkout does not read) the start goes on with one line, !
    lot station: not checked: whether the skills of <worktree> follow this cli: <reason>, and its
    event records that reason (unchecked); a skills manifest of the worktree that does not read
    refuses the start as any failed read does
  station end - refused (exit 2, nothing written, the station left open) while a test-code file (a
    test file or a helper tests use) differs from the freeze the lot's tdd ledger held at the last
    station end, unless a test-writer station is open: the line names the station, the last end (its
    run and time), each file as frozen (a red froze it) or open (a red left it open), and the route
    (undo each edit, a file reads as it was with git show <tree>:<file>; a frozen test changes in a
    test-writer station with lot revised; during an uncommitted merge resolution, commit the merge
    first); a ledger that is not the one that end read (fewer entries, or another entry at the end's
    count) refuses every test-code file changed since that end, never frozen ones too; with that
    end's tree lost, the uncommitted test files are held to their freeze; a test-writer's own end
    that closes its start, a file the ledger never named (under the same ledger), a whitespace-only
    rewrite (the freeze compares tokens) and a repeated --event pass this freeze check (the check of
    what the station may write, the next note, still refuses either at an implementer's or a review
    station's end); when what is left cannot settle it (another ledger and no changed test file,
    another ledger with a test-writer station open, no ledger count recorded, the tree and the
    ledger both lost, the worktree gone, a damaged line in events.jsonl) the end goes on with one
    line, ! lot station: not checked: ..., naming why (at most 5 files, then the count of the rest),
    and its event records that reason (unchecked); a read the end needs that fails, of the
    worktree's tree or ledger it hands over or of the check, refuses it (exit 2, nothing written),
    naming the read and the route, except an events.jsonl that cannot be read at all, which fails
    the call before any check (exit 1, nothing written, the event could not be written); every end
    records the ledger's entry count and the fingerprint of its last entry, a retry never compares
    them
  station end - also refused (exit 2, nothing written, the station left open), whatever its end
    word, after the frozen test code, while the station wrote a file it may not write: a start
    records stateHash and stateTree, the worktree's tree as it starts (a start that cannot read it
    is refused), and what differs from that tree is judged by kind, committed and deleted files
    included, markdown outside test code free: a test-writer writes test code and, in production,
    only stubs (a new function, method or class whose body throws not implemented) and types,
    implementer and implementer-strong write production, a fixer both (its end is not asked), every
    other station nothing; a file is not counted while it holds what an unbroken chain of the gate's
    own generator runs made of it; a run is judged over the stretches where it is the latest
    station; a file refused for the stretch no later start closed is named with the route, which
    names that stretch's tree; files of a stretch a later start closed can no longer be undone and
    are not refused: the end says them on the ! line (changed between two recorded starts, at most 5
    files, then the count); a file under a folder below the top that held its own package.json at
    the start is not judged, the folder named on that line; a refused end with something unsettled
    prints that line after the refusal; the lines name the station, its run and start tree, each
    file with its kind; under a frozen refusal it adds only the files that one does not name; when
    it cannot be settled (no start tree, a tree or a start text git no longer holds, a merge or
    rebase in progress, the worktree gone, a damaged line in events.jsonl) the end goes on with one
    line of its own, ! lot station: not checked: ..., and its event records the reasons of both
    checks, each once (unchecked); --json holds the printed lines as uncheckedLines, with the line
    of an end written without its fingerprints (next note); a read it needs that fails refuses the
    end (exit 2, nothing written), naming the read and the route
  station write check - what is test code and what is production follows the package's declaration
    at the lot base (see dialecte tdd), a file kind its tsconfig.build.json leaves out by name
    included; one that does not read refuses with its text
  station end - a review reads one content: every end records change and tests (sha256 over the mode
    and content id before and after of each file differing from the lot base, all files and test
    code alone), and the end of a judging station with a word of its own is refused (exit 2, nothing
    written), after the checks above, when change differs from its start's: the refusal names the
    files that differ from the start's tree (none when git no longer holds it) and two routes, put
    them back or end with --verdict failed and review again; a file a gate generator rewrote during
    the review counts; when the fingerprints cannot be read, such an end is refused, and any other
    end (failed and limit too) is written without them with one line, ! lot station: not checked:
    the content this end hands over: ...; a judging end whose start recorded no change is written
    with neither, and with a word of its own says that this review covers nothing; these lines are
    in uncheckedLines under --json and no event records them; a simulated lot with no worktree, or
    one whose worktree folder is gone, records neither
  station status - a red records the fingerprint of the lot's test code: a test review of those same
    tests stands for it, before or after the red, so unchanged tests are not reviewed twice; an
    approve with no tests recorded is asked again, an approve of other tests asks a new tdd red (the
    test-writer once an edit station closed the window), and no approve before an implementer's back
    stands
  station start test-writer|implementer --reopen - <why> (one line, at most 200 characters) with
    --step <n> reopens a lot that landed through its change request and reads ready: a transition
    reopen (state working, placed at that step, copying the landing's number, url, head and time and
    the reopen round, the highest snapshot round plus one) is written before the start, the change
    request approved at its head is first taken back out of the queue (a draft again; one nothing
    can merge is left as it is), a lot merged by git is refused (exit 2, dialecte lot close), a lot
    whose merge cannot be read (its branch or base ref, its records) is refused naming why (exit 2,
    nothing written), a lot with no landed change request, not ready, a step out of range, a station
    that reopens nothing or a start of a ready lot without --reopen is refused (exit 2, nothing
    written); a start with --reopen on a lot reopened already records the start alone; the host
    refusing the queue step refuses the start (exit 1, nothing written); a reopen that cannot be
    recorded refuses it (exit 1, nothing started); the lot reads working until lot land lands it
    again, which appends a ready transition after landing.json
  station end - while an edit station's start stays open after the end (the walk's running start), a
    line names it and its end; --json open { station, run, at, end }, or openWarning when it could
    not be read
  --by orchestrator - refused (exit 2, nothing run) for every verb that signs, run from a lot's
    workplace (its own worktree, a -round-<n> or -verify throwaway beside it), whichever --by of the
    line names it, in any casing and spacing: on a form any signer takes, a lot signs --by
    lot-session; on a form a person or the orchestrator signs (or a person alone), the refusal names
    the main checkout line to run, and lot brief is told both; the orchestrator signs from the main
    checkout
  <id> - an index (171 = 0171), a full name, a lot folder or .dialecte/lot; a write verb needs an
         index unique across every store of the store list, a word naming an existing folder is that
         folder
  exempt|accept|revised|gone|moved|mutation - write .dialecte/lot.json at the package root (tab
                                              JSON), keeping the rest; gone <case> --by writes the
                                              lot store, not the lot file
  moved - a case of the lot moved by a split or a rename of its file or describe after its red (its
          own title is part of its test call): two cases, or a file (never a glob) and the file or
          glob its cases moved to under the same names, several files into one each with its entry;
          tdd red carries the red (flag moved) when the test call and the test code it reads are as
          that red froze them and it does not pass on the base production, else refuses (an earlier
          case with no red, or a red of another call, is skipped instead when the new case is
          declared revised or holds its own accept); for case entries, a from may be an accepted
          case that left the change, or the to of another entry (a chain, followed to its last
          case), a loop is refused; the accept of a from carries along the move to the last case (a
          file entry is one hop and carries reds only), and an accept of a revised case the store no
          longer backs reads retired: revised
  accept - a case is <file>::<name>; an accept counts for the version of the case it names: an
           edited case needs a new one
  accept|revised|gone|moved <case> - the case id is read among the cases the verb knows (accept,
    revised and moved <to>: the change's cases now; gone, voided and moved <from>: the package's
    cases with a red receipt in the ledger), quotes folded, the printed label first (the title and
    its [project], as a line prints it), else the whole title when exactly one case has it, else a
    trailing [p] as project p; the canonical label is stored (moved written without [project] is
    stored without it, for every project); accept, revised, gone and voided name one case (a case
    several projects run needs its [project]); an id naming no case is refused (exit 2, nothing
    written) with the nearest whole ids, or with <file> is not a test file of the lot's change; when
    a test file of the change lists no case (it fails to load, say), accept, revised and moved fail
    (exit 1, nothing written) with lot <verb>: <count> test file(s) of the change list no case:
    <files>; tdd status names why; lot accept outside the lot's own worktree is refused with its own
    line; a moved of two cases reads the cases, so only the async entry of dialecte lot runs it
  accept - needs engine evidence for the case at its hash now, the first of: a round red
           (round-<k>), passing on the lot base (tdd red's base verdict, its reason written existing
           behaviour (passes on the lot base): <reason>), a person on a case with no red receipt
           (--by <who> --lot <lot>, from the main checkout of the lot's repository; never an
           orchestrator, a lot session or a station); a case with a red receipt is refused: it can
           be proven, and an edited test goes back to the test station (lot station <lot> start
           test-writer --step <n>, lot revised, tdd red); without evidence, outside the lot's
           worktree, or signed elsewhere: refused, nothing written (a changed test file that lists
           no case, it fails to load in any project or holds no test, is exit 1, nothing written);
           the evidence is appended to the lot store's accepts.jsonl, and an entry without its store
           line (or whose case changed) is shown and never counted by tdd red, green, status, the
           gate, the commit hook and the card
  accept --by - a person's accept never counts for a case with a red receipt: refused (exit 2,
    nothing written), naming the case's route: none when it is proven, tdd green for a red at this
    version, else putting the test file back, or the test station's lot revised then tdd red (an
    edit of the test that makes it fail when it passes on the base too, or, for a guard by nature, a
    person's lot voided)
  gone <case> --by - a person retires the red receipts of a case that left its test file or the
    change (run from the main checkout of the lot's repository; never an orchestrator, a lot session
    or a station): every receipt of the case written up to now is skipped (retired), so tdd green
    owes it no verdict, nothing carries it, and a same-named case put back starts without proof;
    refused (exit 2, nothing written) when the case holds no red receipt in the lot, its newest red
    is retired already, or the case is still in its test file and the change (put it right instead;
    when its red no longer stands for the case, a person voids it with lot voided); a changed test
    file that lists no case (it fails to load in any project, or holds no test) is exit 1, nothing
    written; the retirement is appended to the lot store's retirements.jsonl, never removed, and a
    gone <case> without --by is refused, naming the line a person runs
  voided - a person voids the red of a case still in its test file, one that proves nothing or no
           longer stands for the case (voided <case> <reason> --by <who> --lot <lot>, from the main
           checkout of the lot's repository; never an orchestrator, a lot session or a station):
           every receipt of the case written up to now is skipped (retired), its refusals and base
           verdicts included, so the case reads as never run: tdd red proves it again, or finds that
           it passes on the lot base, where lot accept can then record it, or a person accepts it
           (lot accept --by); tdd red carries no red back to it from an earlier title of a lot moved
           entry, nor past it to a later one; refused (exit 2, nothing written) when the case holds
           no red receipt in the lot, its newest red is void already, or the case left its test file
           or its file left the change (lot gone); a changed test file that lists no case (it fails
           to load in any project, or holds no test) is exit 1, nothing written; the retirement is
           appended to the lot store's retirements.jsonl, never removed, and a voided without --by
           is refused, naming the line a person runs
  revised - a file or a glob covers every case of its files
  revised - a file or glob entry naming a red case's test file or a changed file of its test code
            covers it while it waits for its green: its file or a changed file is enough, then tdd
            red judges it on the lot base (red there: flagged red on base); an exact entry
            (file::case) sends it to the base too, and records it revised when the base cannot run
            it: it cannot load the test file for a module the lot adds, its production lacks a name
            the lot adds and the test reads, or it lacks a git-ignored input (a file or glob entry
            is refused, naming the exact entry); a name is an export or a key of an exported object,
            also in a file whose change is not additive
  revised - only in the lot's worktree while a test-writer station of the lot runs (lot station
            <lot> start test-writer --step <n>): else refused naming the running station or on a
            waiting, ready or closed lot the route its state takes, nothing written; the revision is
            appended to the lot store's revisions.jsonl, and an entry without its store line or its
            station run is shown and never counted
  --remove - drops the accept, revised, gone or moved entry written exactly so (a list left empty
             leaves the file); an entry its list does not hold is refused, naming the closest ones,
             nothing written
  mutation - absent: changed when the diff touches the declared scope, off otherwise; gate = changed
             that the hand-over waits for
  finding - appends R<n>-<k> open to <folder>/findings-ledger.md (made when absent)
  finding - a round above the cap without its go-ahead is refused (exit 2, nothing written), but a
            round of the independent review (one past the last snapshot round per independent pass)
            and the reopen round of each reopen
  decide - rewrites that finding's state cell, every other byte kept
  decide - fixed is signed: --by a person or the orchestrator, from the main checkout (a lot
           session, a station, the independent reviewer included, and an agent label are refused,
           nothing written), and decisions.md takes the row fixed <id> round <n> naming the signer
           before the cell is rewritten; --by on open, fix-to-verify, accepted or logged is refused
  decide - fixed <n> names a snapshot round of the folder or one of the independent rounds after the
           last one: else refused (exit 2) naming the rounds; a ledger row naming no such round is
           flagged fixed <n> (no such round) on the card's review line
  snapshot - from anywhere, copies what git status lists in the lot's own worktree (a plain
             hand-over folder: the work tree it runs in; a lot with no worktree, or whose worktree
             is no work tree, refused naming it, nothing written) to round-<n>/, the deletions to
             round-<n>.deleted, HEAD to round-<n>.base, { schema, at, stateHash } to
             round-<n>.state; the folder is a lot folder or stays outside every repository; -- ends
             the options; a snapshot of a store lot is refused (exit 2, nothing written: no round
             files, no risk line, no go-ahead row) while an edit station of the lot is open, naming
             its end line, dialecte lot station <lot> end <station> --run <run>, checked after the
             round-taken and worktree refusals and before the risk derivation and the cap; a
             snapshot of a store lot is also refused (exit 2, nothing written) while uncommitted
             test code or production changed after the lot's last station end outside any station,
             naming each file (a file the gate's own generators wrote is left out, as for station
             start), the route (undo each change, take the snapshot again) and the station that
             writes each kind, when the walk next names it, or while a merge or rebase is in
             progress; checked after the open edit station; a lot with no end yet is not checked,
             silently; when the last end's tree is lost, or a line of events.jsonl cannot be read
             and nothing is listed, the snapshot is taken with one line, ! lot snapshot: not
             checked: ..., naming why; a damaged store lot is checked like any other; a git read of
             the worktree that fails stops the snapshot (exit 1, nothing written); the risk class is
             derived again from the diff first and appended to risk.jsonl as a derived line only
             when the snapshot goes ahead, a refused snapshot writing nothing (a derivation that
             cannot run prints ! risk class not derived: <reason> and appends nothing); the cap of
             review rounds is the rounds of the higher of the effort's class and the class derived
             now (else the last derived line's) (low or light 1, medium 2, high 3; the effort is the
             last line of lot risk --effort, else the lot's; a class above the effort prints ! risk
             class now <class> (<reason>): cap <cap>); with no effort recorded the cap is 1 and a
             later round is refused (exit 2) naming dialecte lot risk <folder> --effort
             low|medium|high --by <who>; a round above the cap of an effort is refused (exit 2),
             naming what set the cap ((effort <e>), or (effort <e>, risk class <c>) when a class
             raised it), unless it is the reopen round of a reopen (one per reopen, allowed above
             the cap) or --beyond-cap --by <who> --reason <text> gives the go-ahead, written to
             decisions.md as round <n> beyond the cap of <cap>: <reason> before the snapshot (once:
             a retry finds it); --beyond-cap within the cap, --by or --reason without it, and --by
             or --reason holding a forbidden word are refused (exit 2), nothing written
  choice - appends | decision | who | yyyy-mm-dd | to <folder>/decisions.md (made when absent)
  choice - a decision the go-ahead reader would read as a beyond-cap go-ahead is refused (exit 2):
           lot snapshot --beyond-cap writes it
  snapshot --beyond-cap - --by is a person's signature in a store lot's folder: run from the main
    checkout of the lot's repository, never by an orchestrator, a lot session or a station (exit 2,
    nothing written)
  standard - writes <folder>/standard.json (state, note, time), read by the card's standard line;
             outside (the lot's asks answered outside the documents, written by ask itself) warns,
             and fails at effort high unless the record's confirmed flag is true (written by ask
             once a person confirmed every outside answer; by hand false): the flag decides, never
             the note text
  delta - per file, the diff from round-<n-1>/ to the lot's own worktree now, from anywhere (a plain
          hand-over folder: the work tree it runs in); --worktree adds a throwaway worktree holding
          round n-1 and prints its removal command; the reopen round of a reopened lot shows the
          files changed since the landed head it supersedes, and --worktree is refused for it (exit
          1); for a lot kept on purpose it prints kept by decision: <why> (by <who>, <date>): the
          throwaway stays with the lot instead, and --json carries kept and no removal
  recap - the <details> part of a change request from the hand-over's records only; writes nothing
  verify - from the main checkout of the lot's repository: appends { schema, at, by, note, state }
           to <folder>/verify.jsonl in one write, state the state hash of the lot's own worktree (a
           plain hand-over folder: the work tree it runs in); a lot with no worktree (a simulated
           lot) or whose worktree is no work tree is refused naming it, nothing written; a change of
           the tree after the last round-<n>/ snapshot is a late fix: the card warns and handover
           run refuses it (exit 2) until a verify covers the current state (one later change needs a
           new verify); a snapshot with no round-<n>.state (an older cli) is not checked; no
           snapshot yet (nothing is late), --by or --note missing, blank or not one line, or holding
           a forbidden word are refused (exit 2), nothing written
  report - reads files only (no git, no process, nothing written): the lot's stations, tokens,
           money, time, suites per station by time, heavy steps, folders and review rounds from its
           events.jsonl, transitions, ledger and cards.log; a number nobody reported is unknown,
           never 0; a run's model is the one that served it, (asked <model>) behind it when it
           differs from the one set; the agents line holds the cost index when a run has one: (input
           + output + cache write) x the asked tier's weight (fast 1, standard 4, strong 16,
           frontier 48), for a command run served as asked only; --json holds per run servedModel,
           served (asked, mixed, other, unknown) and costIndex, costIndex per station and in totals,
           and the weights used in costWeights; a step family whose runs may be unrecorded reads
           unknown with the reason; --feature lists every lot of that feature in every store
           (simulated ones counted apart, listed by --simulated; a lot whose folder is gone is read
           from its cards.log line), a kept lot marked kept; next: the lot's own next command, for a
           committed or canceled lot kept on purpose whose worktree or branch is left lot unkeep
           (prune would keep everything); a kept lot adds a kept line and kept in --json
  stats - what the landed lots of the last --days <n> days used (a whole number from 1 to 3650,
          default 30), from every store of the list and of the folder it runs from; reads files only
          (no git, no process, nothing written): a row per risk class (median tokens and cost index
          over the lots whose totals are exact, lower bounds and unknowns counted beside it), per
          station (runs, tokens, index, time, marked ≥ when a run has none) and per tier (runs by
          how they were served), and the reported money; a lot whose landed fact, own commits or
          events file cannot be read is left out and counted as damaged, an unreadable risk record
          counts as class unknown, unreadable event lines are counted as skippedLines and make the
          figures they reach lower bounds (≥), and a store that cannot be listed is named; station
          runs only: a session outside a station is not counted; --json { schema: 1, from, to, lots,
          byClass, byStation, byTier, money, damaged, unlisted, costWeights } under
          lot-stats.schema.json
  report --kept - every lot kept on purpose of every store of the list and of the folder it runs
    from, real, simulated and damaged, each read once and filtered on its keep first: <name>
    <state>  kept since <date> by <who>: <why>  · worktree present|gone|unknown · branch
    present|gone|unknown, sorted by name, then <n> kept lot(s) (no kept lot: exit 0); next lot
    unkeep; --json { schema: 1, lots: [{ lot, state, kept, worktree, branch, next }] } under
    lot-report-kept.schema.json; an id, --feature or --simulated beside it exits 2
  export - copies a lot folder to <dir>/<full name>/ without asks/ (links kept as links, those
           pointing outside it named), adding the lot's cards.log lines and registry entry; refused
           for a <dir> inside a git work tree and for an existing <dir>/<full name>; every copied
           file compared by size and sha256 (events.jsonl as a prefix) before the rename, one more
           copy on a difference; the source is never written
  prune - removes what a committed or canceled lot leaves behind, each item on its own proof: the
          lots named by id, else the lots of --feature in every store of the list, else every lot of
          every store (--all), else every lot of the store of the folder it runs from; base branches
          fetched first; per lot its line (state, landing) and one line per item - its worktree (the
          same proof as lot close: kept with why), its review throwaways (recorded by a step's
          throwaway-add, or cut by hand at a commit of the lot with no commit of their own and held
          by no store lot - its own worktree or branch, or the lot its root .dialecte/lot link
          names, a lot whose identity does not read included: they go when every changed path is
          held by a commit, else kept naming the path held nowhere), its branch and its throwaways'
          branches; a lot kept on purpose (lot start --keep, lot keep) keeps every item, reason kept
          by decision: <why> (by <who>, <date>), before any proof, damaged or not; an open lot's
          items are kept, reason lot <name> <state>; a branch is kept while it is the base, the
          branch the main checkout is on, an open or damaged lot's branch (a lot whose identity does
          not read holds the branch its registry entry names), the stack parent of an open or
          damaged lot (its stack.json read without its identity), a pending hand-over's or a
          stash's, while deleting it would lose a commit (a canceled lot's names its commits and the
          command to delete it anyway), and goes after its worktree when one checks it out; a lot
          whose worktree is gone and whose landing is not proven is listed stale with the command to
          stop it; without --yes the plan only; --yes acts in order (worktrees, throwaways,
          branches), each proof read again at the move, the lot's keep first (a keep, a damage or a
          folder gone since the plan keeps the item): a throwaway proved again after its move, a
          branch deleted at its proved tip only (git update-ref -d), a branch still parked in the
          trash listed waiting for the trash; a throwaway's --force removal starts only after its
          second proof, so a file written into it in that moment goes with it; a deleted branch is
          restorable with git branch <branch> <tip> (its removing line in cards.log holds the tip)
          until git's garbage collection, its upstream config is not restored; worktrees git refused
          to delete from the trash for more than ten minutes are listed with their git status and
          the forced removal, a throwaway its second proof left in the trash with why and the
          command that moves it back; an item is kept too while its removal would lose a commit or
          the git read it rests on fails or reads damaged data (named, with its route), never read
          as empty: a failed read ends with dialecte lot prune <lot>, to run once git reads it
          again, damaged data (git reads it as valid) with the command that deletes it anyway; the
          branches' loss is read for the whole run at once, so one unread read there keeps every
          branch it would delete, each naming it; a commit of a landed lot whose change the landed
          tip holds (the rebase at land moved its lines) is no loss; a lot whose repository is gone
          (moved or renamed) is listed <lot> (<state>, repository gone: <path>) with no item,
          nothing of it touched, exit 0 as for a kept lot; ids, --feature and --all exclude each
          other; exit 1 when an item meant to go was kept (one another run removed since the plan is
          no failure), 2 for a usage error or an id that names no lot or more than one
  close - closes a lot or a hand-over: a hand-over of the registry (by name or index), or a lot (its
          id, name or index), with no registry entry needed; first the landing of every lot the
          arguments reach (the lot named, the lot an entry registers, the open lots naming an
          entry's worktree and branch) is read, with the host asked for every lot it reads (one
          never pushed by lot land, its branch deleted on origin after the merge, included): merged
          (its tip on the base, its change request merged - the one landing.json names, else the
          newest of its branch whose head the branch reached, a change request opened by hand
          included - or its work contained in origin/<base>, a squash read offline) writes its
          landed fact in <lot folder>/landed.json, commits its pending entry (a lot with none is
          closed as the lot itself: no registry entry is made) and every outcome reaching it carries
          the line landed on <base> at <commit>: <how>, landed in --json; a lot kept on purpose
          keeps its worktree, reason kept by decision: <why> (by <who>, <date>); a lot named by its
          id that is open is kept with lot <name> <state>: why (its work not in the base, its change
          request closed, the commits it holds since part of it landed, or the host's silence); a
          lot whose branch and worktree are gone reads its landing from the latest card line of its
          own or of a hand-over on its branch whose entry names its worktree, written since the lot
          was made; a canceled lot closes, its landing never read; then for each committed or
          abandoned hand-over, and each committed or canceled lot named by its id: its final record
          first, the card line in the repository's cards.log (a catch-up one when none exists, for
          every hand-over of the worktree, read back), then a removing line, then its worktree moved
          to .worktrees/_trash/ and removed in the background by git worktree remove without --force
          (git refuses one written into since the check: it stays in .worktrees/_trash/), its
          node_modules parked in .worktrees/_pool-<repository>-<n>, its caches to their own _trash/
          entries, then a removed line (trashed or kept); a commit dropped from its branch (reset or
          rebased away), held by the branch reflog alone, is named under the closed line: git
          expires it with that reflog (gc.reflogExpireUnreachable), as it would have with the
          worktree's; a landed or canceled lot's own lot files (its root .dialecte/lot link naming
          the lot's folder): the root's .dialecte/lot.json and each package's (the folder of a
          package.json git tracks, or one the lot deleted), archived in that folder first (lot prune
          and lot close --feature archive the same way), the root's as lot.json and a package's as
          lots/<package path>/lot.json, or lot.landed.json beside a lot.json holding other bytes,
          never over one and read back, kept naming both archives when both hold other bytes; every
          lot file it counted read again right before the move, one rewritten since keeping the
          worktree, nothing archived; a lot file is removable only when empty or byte-equal to an
          archive of its own package path; kept first when a lot holds it: an open, damaged or kept
          on purpose lot naming it, or the lot its root .dialecte/lot link names (a lot whose
          identity does not read included, reason lot <name> damaged; a lot folder present in the
          store but not read, lot <name>: its records do not read; a lot folder gone or moved aside
          holds nothing), the holding lot first (reason lot <name> <state>, or its kept text), then
          with why when it is the main checkout, on another branch than the hand-over's, locked,
          another hand-over of the same worktree is neither committed nor abandoned, a link from
          outside it points into it, it holds a path on disk that a flag (skip-worktree,
          assume-unchanged) hides from git status (<n> path(s) hidden from git status, first:
          <path>; a flagged path absent from disk, as in a sparse checkout, keeps nothing), dirty, a
          landed lot holds commits made since its landing (<n> commit(s) made since its landing:
          <commits>), its removal would lose a commit (<n> commit(s) its removal would lose:
          <commits>: a commit only its HEAD or HEAD reflog reaches, that no surviving branch, branch
          reflog, tag, landed tip or remote-tracking ref holds, nor the same change at the same
          place (a commit of theirs with the same diff, its hunk line numbers included) - a commit
          made on a detached HEAD; a commit of a landed lot whose change the landed tip holds is
          none), or the git read it rests on fails or reads damaged data (named, with its route):
          dialecte lot close <name> once git reads it again, else the command that deletes it
          anyway, it holds ignored files its removal would delete that nothing else holds (rebuilt
          folders, dialecte.rebuiltIgnored folders, the .dialecte/lot link, an empty or archived
          .dialecte/lot.json, what a skills sync wrote there (a readable manifest and what it lists:
          links, copies carrying its marker, station agent files, edits to them included) and copies
          byte-equal to the main checkout's go), a process or a mutation run works there, lot close
          itself runs from inside it, or the processes are not known, or the final record cannot be
          kept or the lot's commit is not known; the branch never touched; a hand-over already
          closed, or a lot whose worktree a recorded removal moved, answers <the id given> already
          closed (<the other id of the same lot>), exit 0 (--json: handover the id given, also the
          other id), nothing moved (a lot whose worktree is gone with no such removal: nothing to
          close), its lot's landed fact still recorded when the host proves the merge (its landed
          line beside already closed); exit 1 when one is kept, 2 when a name or index is neither a
          hand-over nor a lot (the others are still closed); then the other settled lots of the
          repository are swept as at lot start and the worktrees made outside the engine counted,
          one line each when there is something to say, not on a usage error; --json stays the array
          of the named outcomes (the lines of the sweep and of the outside count go to standard
          error)
  close - --feature <name> closes a feature at a pipeline's last step: its lots in every store of
          the list (simulated ones left out); none answers no lot of the feature, exit 1; a lot of
          it neither committed nor canceled refuses the whole close, listing each with its state,
          exit 2, nothing moved; else lot prune's plan without branches, acted at once (removing
          lines by lot-close): every lot worktree and recorded review throwaway of the feature
          closed on its own proof, kept when its removal would lose a commit or the git read it
          rests on fails or reads damaged data (named, with its route): a worktree's is dialecte lot
          close <name>, a throwaway's dialecte lot close --feature <feature>, branches untouched and
          not listed (lot prune removes them); then the rehearsal clones of the machine's scratch
          roots whose marker names a hand-over folder of a lot of the feature (its lot folder, or
          the folder of a committed or abandoned entry naming exactly one lot's worktree and branch;
          two such lots keep it: owner not single: <lots>): a dead one (its pid gone, or running
          with another start time) that no process works in and no link reaches (links read in this
          workspace and every workspace of the feature's lots; the processes read first, then the
          lots and the links, again before the moves, the planned lot's keep read on its folder)
          moved to the workspace's .worktrees/_trash for its own .worktrees/_scratch, else its
          scratch root's dialecte-trash, with removing and removed lines (item clone); one alive,
          whose marker cannot tell (no marker, no pid, no start time, an unreadable one), a process
          works in, or the processes or links cannot be read, kept and named for dialecte worktree
          prune; a kept lot keeps every item, clones included, with its kept text, and a lot damaged
          by the time its clones are read keeps them at the plan with its damaged text; a clone of
          another hand-over is listed, never moved; --json { open, lots: [{ lot, state, landing,
          items: [{ item: worktree|throwaway|clone, name, decision, outcome }] }], clones: [{ clone,
          kept }] }; a lot name beside --feature is a usage error (exit 2); a lot whose repository
          is gone (moved or renamed) is listed <lot> (<state>, repository gone: <path>) with no
          item, nothing of it touched, exit 1; exit 0 when every item of the feature went, 1 when
          one was kept
  places - station: skip from the main checkout, start | end | --from in the lot's worktree;
           finding: in the lot's worktree; renew: in the lot's worktree; standard: in the lot's
           worktree; decide: open | fix-to-verify in the lot's worktree, fixed | accepted | logged
           from the main checkout; delta: --worktree in the lot's worktree, anywhere; review:
           --comments in the lot's worktree, anywhere; land: in the lot's worktree; approve: from
           the main checkout; verify: from the main checkout; close: from the main checkout; prune:
           from the main checkout; snapshot: --beyond-cap from the main checkout, anywhere; accept:
           --by from the main checkout, anywhere; risk: anywhere; design: --approve | --waive
           outside the lot's worktree, anywhere; unkeep: outside the lot's worktree; answer: outside
           the lot's worktree; scope: --add from the main checkout, where --by says; settings:
           --repin from the main checkout, anywhere; brief: where --by says (a path move or an
           appended lot from the main checkout); choice: where --by says; start: anywhere; stop:
           anywhere; keep: anywhere; describe: anywhere; recap: anywhere; status: anywhere; session:
           anywhere; report: anywhere; stats: anywhere; prime: anywhere; result: anywhere; wait:
           anywhere; forecast: anywhere; export: anywhere; exempt: anywhere; revised: anywhere;
           gone: --by from the main checkout, anywhere; voided: --by from the main checkout,
           anywhere; moved: anywhere; mutation: anywhere

exit codes:
  1  risk --effort: the line could not be written
  2  risk: usage; unknown id; a damaged store lot; --effort below the class without --reason, no --by, a forbidden word, a lot that is committed, canceled or failed
  2  start: an effort below the risk class without --by and --reason; --keep with a brief keep
  2  keep, unkeep: usage; unknown or ambiguous id; a forbidden word, a path, a link, a reference or a plan entry id; keep.jsonl unreadable; unkeep from the lot's own worktree or one of its review throwaways (-round-<n>, -verify)
  2  report --kept: an id, --feature or --simulated beside it
  1  station: the event could not be written, or another station start or end held the station lock of the lot for 10 s; a reopen the host refused at the queue step or that could not be recorded
  2  station: usage; refused (a field (an end without --run, or naming step, round or attempt), the lot state, --event with other fields, over 4,096 bytes, a review end without a verdict; a --reopen refused; a start the walk does not ask; a skip refused); --run naming no start
  1  settings: the re-pin could not be written, or another verb held the station lock of the lot for 10 s
  2  settings: usage; unknown or ambiguous id; records that do not read; a --repin refused, as for a damaged store lot (damage alone does not refuse the read)
  1  report: --feature names no lot
  2  report: usage; unknown or ambiguous id
  2  stats: usage (--days out of range, an id or a word, an unknown option)
  1  export: the check failed twice, nothing left
  2  export: usage; refused
  3  wait, result: input-required
  4  wait: an agent failed or hit a limit, run again
  5  wait --timeout, result: still working
  6  status, wait, result: the lot is damaged: a person must look
  2  every verb: the cli is older than the version a repository the invocation reaches asks for (the cli floor); nothing done
  2  every verb: the cli runs from a linked worktree of the cli repository and the invocation reaches a work tree of that same repository (a worktree never judges its own repository); nothing done
  2  every verb: the cli is a stale build, its checkout's build sources no longer those it was built from (run the command again, then npm run build or the checkout's sources); nothing done
e.g. dialecte lot finding ../handover --round 1 --severity nit --at src/a.ts:3 "a finding"
```

Verbs: `start`, `status`, `forecast`, `risk`, `wait`, `answer`, `result`, `prime`, `session`, `renew`, `stop`, `scope`, `settings`, `keep`, `unkeep`, `station`, `exempt`, `accept`, `revised`, `gone`, `voided`, `moved`, `mutation`, `finding`, `decide`, `snapshot`, `choice`, `standard`, `delta`, `recap`, `verify`, `report`, `stats`, `export`, `brief`, `describe`, `review`, `approve`, `design`, `land`, `close`, `prune`

Flags: `--effort`, `--overlap-ok`, `--by`, `--reason`, `--dry-run`, `--simulate`, `--json`, `--on`, `--keep`, `--from`, `--against`, `--class`, `--timeout`, `--host`, `--force`, `--drop`, `--add`, `--repin`, `--step`, `--round`, `--attempt`, `--agent`, `--executor`, `--vendor`, `--model`, `--tier`, `--session`, `--skill`, `--skill-asked`, `--event`, `--reopen`, `--run`, `--tokens-in`, `--tokens-out`, `--tokens-cache-read`, `--tokens-cache-write`, `--tokens-total`, `--money`, `--duration`, `--exit`, `--verdict`, `--suite`, `--handoff`, `--lot`, `--remove`, `--severity`, `--at`, `--beyond-cap`, `--worktree`, `--note`, `--feature`, `--simulated`, `--kept`, `--days`, `--print`, `--no-open`, `--comments`, `--from-plan`, `--approve`, `--waive`, `--all`, `--yes`

## Where each verb runs

| Verb                        | Runs                                                                    |
| --------------------------- | ----------------------------------------------------------------------- |
| `lot station skip`          | from the main checkout                                                  |
| `lot station start`         | in the lot's worktree                                                   |
| `lot station end`           | in the lot's worktree                                                   |
| `lot station --from`        | in the lot's worktree                                                   |
| `lot finding`               | in the lot's worktree                                                   |
| `lot renew`                 | in the lot's worktree                                                   |
| `lot standard`              | in the lot's worktree                                                   |
| `lot decide open`           | in the lot's worktree                                                   |
| `lot decide fix-to-verify`  | in the lot's worktree                                                   |
| `lot decide fixed`          | from the main checkout                                                  |
| `lot decide accepted`       | from the main checkout                                                  |
| `lot decide logged`         | from the main checkout                                                  |
| `lot delta --worktree`      | in the lot's worktree                                                   |
| `lot delta`                 | anywhere                                                                |
| `lot review --comments`     | in the lot's worktree                                                   |
| `lot review`                | anywhere                                                                |
| `lot land`                  | in the lot's worktree                                                   |
| `lot approve`               | from the main checkout                                                  |
| `lot verify`                | from the main checkout                                                  |
| `lot close --feature`       | from the main checkout                                                  |
| `lot close`                 | from the main checkout                                                  |
| `lot prune`                 | from the main checkout                                                  |
| `lot snapshot --beyond-cap` | from the main checkout                                                  |
| `lot snapshot`              | anywhere                                                                |
| `lot accept --by`           | from the main checkout                                                  |
| `lot accept`                | anywhere                                                                |
| `lot risk --effort`         | anywhere                                                                |
| `lot risk --class`          | anywhere                                                                |
| `lot risk`                  | anywhere                                                                |
| `lot design --approve`      | outside the lot's worktree                                              |
| `lot design --waive`        | outside the lot's worktree                                              |
| `lot design`                | anywhere                                                                |
| `lot unkeep`                | outside the lot's worktree                                              |
| `lot answer`                | outside the lot's worktree                                              |
| `lot scope --add`           | from the main checkout                                                  |
| `lot scope`                 | where --by says                                                         |
| `lot settings --repin`      | from the main checkout                                                  |
| `lot settings`              | anywhere                                                                |
| `lot brief`                 | where --by says (a path move or an appended lot from the main checkout) |
| `lot choice`                | where --by says                                                         |
| `lot start`                 | anywhere                                                                |
| `lot stop`                  | anywhere                                                                |
| `lot keep`                  | anywhere                                                                |
| `lot describe`              | anywhere                                                                |
| `lot recap`                 | anywhere                                                                |
| `lot status`                | anywhere                                                                |
| `lot session`               | anywhere                                                                |
| `lot report`                | anywhere                                                                |
| `lot stats`                 | anywhere                                                                |
| `lot prime`                 | anywhere                                                                |
| `lot result`                | anywhere                                                                |
| `lot wait`                  | anywhere                                                                |
| `lot forecast`              | anywhere                                                                |
| `lot export`                | anywhere                                                                |
| `lot exempt`                | anywhere                                                                |
| `lot revised`               | anywhere                                                                |
| `lot gone --by`             | from the main checkout                                                  |
| `lot gone`                  | anywhere                                                                |
| `lot voided --by`           | from the main checkout                                                  |
| `lot voided`                | anywhere                                                                |
| `lot moved`                 | anywhere                                                                |
| `lot mutation`              | anywhere                                                                |

<!-- /dialecte-reference -->

- `dialecte lot start <brief.json> [--effort low|medium|high] [--by <who> --reason <text>] [--dry-run] [--simulate <scenario>] [--json]` starts a lot from its brief
  (`schema`, `feature`, `repository`, `branch`, `base`, `goal`, `plan`, `scope`, `steps`, `lots`, `effort`, and
  the optional public `summary` and `issue`). `summary` is one sentence a change request may show (one line, at most
  200 characters); a path, a link or a `file:line` in it is refused (`summary: public-text - summary holds a path or
  a link`), as are a plan tag, a ticket number, a standard citation, a reference the package declares, a consumer
  name and a forbidden word (`summary holds a <label>`, the text never printed). `issue` is a positive integer, the
  issue the lot's change request closes. `goal` stays private.
  Every check runs first and every refusal is printed at once (`<field>: <rule> - <detail>`, `{ refused }` with
  `--json`, exit 2), before anything is created: the fields, the repository's main checkout, a new valid branch,
  a base that resolves to a commit, the plan and each step's heading in it, the scope and the lots covering it
  (a lot path is inside a scope entry by path segments: `lib/x` is inside `lib/`, `lib-other/x` and `libx` are
  not; an entry whose glob cuts a name, `src/data*`, compares by string prefix), and the overlap with the open
  lots of the same store, judged by the conflict forecast: a met lot whose work reads clears (a new lot has no work,
  so no conflict can exist; printed `shares <met> with <lot> (forecast clean)`), while a damaged or unreadable lot,
  a met lock file or a forecast that cannot run still refuse, unless `--overlap-ok --by <who> --reason <text>`
  accepts an overlap that names its paths (each one a line of the lot folder's `overlaps.jsonl`, printed
  `! overlaps <lot>: ...` and shown on the card; `lot scope --add --overlap-ok` accepts one the same way, where a
  forecast conflict between the two lots' work refuses too). Then it claims the next worktree index, publishes the lot folder
  `<git common folder>/dialecte-lots/<index>-<repository>-<branch tail>/` (the brief, a copy of the plan, the
  first transition, `identity.json` last; every record written once, read-only), makes the numbered worktree at
  the recorded base commit and its `.dialecte/lot` link to the lot folder. The store is appended to the user's
  store list (`$XDG_STATE_HOME/dialecte/lot-stores` when `XDG_STATE_HOME` is absolute, else `~/.local/state/dialecte/lot-stores`), refused when
  that list sits inside a git work tree. `--dry-run` runs the checks (the store-list refusal included, no
  hard-link probe), names the lot and the start to run next (`next: dialecte lot start <brief path as given>`),
  writing and claiming nothing. A worktree that cannot be made leaves the lot
  `failed` (exit 1), nothing removed, with `next: dialecte lot stop <full name> --reason <text>`; a link that
  cannot be made leaves the lot working (exit 0, a `note:` line, `notes` in JSON; `lot status` reports the link
  missing). Every `--json` exit is JSON: `{ lot, folder, worktree, runner, notes, next }` started,
  `{ dryRun: true, lot, worktree, next }` dry run, `{ lot, folder, state, reason, next }` failed,
  `{ refused, next: null }` a refused brief, `{ schema, error, usage, next: null }` a usage error (exit 2),
  `{ schema, error, next: null }` a stack, carry, word, keep or effort-below-class refusal,
  `{ error, next: null }` any other exit before a lot exists, `{ error, lot, next: null }` a failure once the
  lot exists.
  The effort: the risk class of the scope sets the default (high when a scope entry reaches the package's
  `dialecte.risk.high` list, or may reach it: `src/**` holds `src/lib/store/**`; `effort high (risk) · risk class
  high: ...`). On a terminal, without `--json` or `--dry-run`, the effort is asked with that default
  (`effort for risk class high [high]: `). An effort below the class, from `--effort`, the brief or the answer,
  is refused (exit 2, nothing written, also on `--dry-run`) unless `--by <who> --reason <text>` give the
  go-ahead (both or neither); given, they are recorded on an effort line in the lot's `risk.jsonl` and the start
  prints `! effort medium below risk class high (by <who>: <reason>)`.
- `dialecte lot risk <id|folder> [--json]` reads the folder's `risk.jsonl` and derives the risk class now from
  the worktree's diff against the lot's base, writing nothing: `lot risk: class <c> · effort <e> · cap <n>`, a
  `! effort <e> below risk class <c> (by <who>: <reason>)` line when it is (`(no go-ahead recorded)` when no
  reason is recorded), then one line per reason (`<file>:<line>: <detail>`; a declared file reads `<file>:
  declared` when the list names it, else `<file>: declared <glob>`).
  High: a changed file in the package's `dialecte.risk.high` list (the base's, the main checkout's, the
  worktree's and the lot's base snapshot, together, so a change that drops a glob, or a main that dropped it
  since the cut, still counts it), an added destructive call or git argument in a source file (a line
  that is a comment alone, starting with `//`, `/*` or `*`, is not read), or a runtime package (one with an
  `exports` map) whose API index changed, or whose export source changed against the base while its index did
  not or there is none; light: docs, a version bump, the lockfile, or at most 40 changed lines in at most 3
  files; medium otherwise. A derivation that cannot run (a repository with no commit yet) falls back to the
  last derived line, else `class unknown`, and the read ends with `! risk class not derived: <reason>`, exit 0.
  `--json` prints the read as one object `{ class, reasons, effort, below, cap }`, versioned by the JSON schema
  `src/commands/lot-risk.schema.json` (draft 2020-12, version 1). `dialecte lot risk <id|folder> --effort low|medium|high [--class
  high|medium|light] --by <who> [--reason <text>]` appends `{ schema: 1, kind: "effort", at, effort, class?, by,
  reason? }` to `risk.jsonl` (the last line wins; the same effort, class and reason again: `already`, nothing
  written, so a reason given after the class rose is a new line);
  an effort below the class needs `--reason`; a class that cannot be derived now (a `package.json` or a base that cannot
  be read, no work tree) counts as high, never as an older recorded class, so `low` and `medium` are refused naming why:
  repair what the line names, or give `--reason`. Exit 0 read or recorded; 2 for a usage error, an unknown id, a
  damaged store lot (`lot risk: <name> damaged: <reason>`, read or write), no `--by`, below without `--reason`,
  a forbidden word or a committed, canceled or failed lot, nothing written; 1 when the line cannot be
  written. `lot snapshot` (only when it goes ahead) and `handover write` append a `{ kind: "derived", class,
  reasons, from }` line; a derivation that cannot run prints `! risk class not derived: <reason>` and appends
  nothing.
- `dialecte lot status <id> [--json]` derives the lot's state from its records (`working`, `input-required`,
  `ready`, `committed`, `canceled`, `failed`), with the worktree and link checks and the exact next command (the
  text form adds an `also:` line when there is one, five lines at most); it
  writes nothing; it reads the lot's records, and through git its landing. In a CI-first repository, for a lot with a
  worktree that is not committed, canceled or failed, `lot status` and `lot prime` also read the lot's gate config
  (through git) and print, outside that line limit, `local tests: <what runs on the machine, the rest being CI's>`
  (`tests` in `--json`; the prompt of a `test-writer`, `implementer` or `fixer` session the runner starts says it as
  `Local tests of the lot:`). A real working lot's next station is walked from its
  records (`nextStation`: per step test-writer, `tdd red`, test-reviewer at medium or high effort,
  implementer, a whole `tdd green` (the claim; a worktree cli that writes no step events keeps `gate --fast` too);
  per review round its snapshot, reviewer, fixer or adjudicator and the same claim, from the highest reviewed round on: a round below it is not asked, and neither is a round
  with a snapshot and no completed reviewer run below the highest snapshot round, so the walk names no round
  these two rules refuse; a round station with two ends in a round counts by its last completed one, as the start
  check counts it (an end that failed after a completed one is not asked again, so the walk names no start of that
  station and round the start check refuses as run already or passed); then `gate --full` after the last edit
  station, `contrib` for a producer, the
  independent review, the hand-over to write; the first unmet one wins): the text form prints it after the
  state line, `station implementer step 2 of 3 · round -/2 · effort medium` (`<what>` may be `reviewer
  round 1`, `tdd green (implementer step 2 ended, claim unchecked)`, `implementer running
  since <at> (run <run>)`, `lot snapshot round 2`, `question to the person (round cap 2 reached)`, `handover write (no
  hand-over written)`, `unknown (<why>)`), the position line given up first, and `next` is that station's
  command (`dialecte lot station <name> start implementer --step 2`, `... end <station> --run <run>`, with `--verdict <approve|fix-then-repass>` (`<approve|back>` for the test-reviewer) for a judging station, the
  check's command, `dialecte lot snapshot <name> --round <r>`, at the cap its `--beyond-cap` form), `also`
  keeping the manual line; a hand-over to write and an unknown position keep the manual line. The manual line
  follows the repository's landing flow, as `lot start` prints it too: `run the stations, then dialecte lot land
  <name>` in a CI-first repository (its `.github/workflows/ci.yml` runs on `merge_group` and holds the
  `ci-ok` job), `run the stations, then dialecte handover write <lots.json> --out <name>` elsewhere. A station
  is ended by an end with exit 0 or none and a verdict other than `failed` or `limit`; a start with no end
  is running until a later station start comes (an end of another run, a snapshot or a check never
  closes it: the station's own `tdd red` and `tdd green` run inside it), `no end` after; an end takes its
  start's step, round and attempt (a legacy end that names none); an end of another name, or one with no start
  that places it, is `unplaced`. A claim is checked by a later `step.end` of its kind with exit 0 (a narrowed `tdd green` never proves a claim: when one came after the run that claims, and after the last
  whole green, the `why` ends `; the last tdd green named its tests`) in
  the lot's own worktree (never `throwaway`, no later failed run of the kind, no newer failed gate
  record), or by one inside the station's run whose `stateHash` is the one its end recorded (the tree it
  handed over). A review round's claim alone, with no `tdd green` in its window, is also proven by the last
  `tdd green` before it when all of these hold: that green was whole, passed, and of the lot's worktree; its state hash
  and judged key are the claim's; `.dialecte/lot.json` and the lot's accept, revision and retirement lines read as they
  did before it ran; and no `tdd red`, nor failed or unfinished `tdd green`, stands after it (a later one withdraws the
  proof). The judged key covers the lot base, the gate base, the base branch tip's hook list, the `file:` dependency
  folders and the cli version; events without it are never reused, nor is a green with `--base` or of a package below the
  worktree root. It does not see `node_modules`, `dist`, the machine lists or a cli rebuilt at the same version; when the events say the worktree's cli writes no step events, its tdd ledger and green gate
  records after the end stand in (a later green record of a gate mode covers every earlier claim of that
  mode), else `unknown (the worktree's cli records no steps)`. A reviewer round whose end carries no word of
  its row is passed: `next` names the next round (its snapshot, its reviewer, or the cap question). A
  test-reviewer or independent-reviewer end without its word is named again (run it again). `--json` adds `station` (`{ kind, station, check, step, round, why,
  unplaced, noEnd }`, `null` for a simulated lot) and `rounds` (`{ review, cap, effort, steps, beyondCap:
  [{ round, by, reason }], independent }`, `effort` the level the cap is taken from or `null`, `steps` the
  brief's count; the text form prints from them) and `effort` (`{ level, source, riskClass, below }`,
  `source` `risk-line` for an effort recorded by `lot risk`, `riskClass` the last derived line or `null`; the
  text form adds `! effort <e> below risk class <c> (by <who>: <reason>)` when it is below, `(no go-ahead
  recorded)` when no reason is recorded). Other states, a
  simulated lot and `lot start` keep their next. A damaged lot (a folder of the store whose name has a lot
  name's shape and whose records do not hold: no readable `identity.json`, one naming another folder, or a record
  that fails its check) answers `<name> damaged: <reason>` then `next: dialecte lot stop <name> --reason <text>`
  (`{ schema, lot, state: "damaged", reason, next }` with `--json`), exit 6, never `no lot`; the reason is a fixed word
  of the cli, never a field of the record, and a lot with an unreadable identity is named by its folder. Exit 0 for a lot found, 2 for an unknown or ambiguous id
  (`{ schema, error, next: null }` with `--json`) or a usage error (`{ schema, error, usage, next: null }`). An
  `<id>` is an index (`171` = `0171`), a full name, a lot folder or `.dialecte/lot`; a word naming an existing
  folder is that folder; a damaged lot is named by its id (index or full name), a path to it does not find it. The review rounds' verbs take `<id|folder>` the same way (a write needs an index
  unique across every store of the list), and a lot folder is accepted as their hand-over folder although it
  sits in the git folder. Two workspaces of the store list may give the same full name (the same index,
  repository folder name and branch tail): that name is then ambiguous (exit 2 listing both); give the lot
  folder instead.
- A reopened lot: a lot that landed through its change request reads `ready` until a station start carries
  `--reopen "<why>"` (`test-writer` or `implementer`, with `--step <n>`). That start writes a `reopen` transition
  before the station event: state `working`, placed at the step, copying the landing it supersedes (number, url,
  head, landing time) and the reopen round (the highest snapshot round plus one). The change request approved at
  its head is first taken back out of the queue (a draft again); a lot merged by git is refused and closed with
  `lot close`, and one whose merge cannot be read (the main checkout's `package.json`, its branch or base ref, its
  records) is refused naming why, with exit 2 and nothing written: whether it is merged is not known. The lot reads `working` until `lot land` lands it again, which appends a `ready` transition after
  `landing.json`. The reopen round is reviewed like any round (`lot snapshot`, a reviewer, `lot delta` showing the
  files changed since the landed head); one reopen round per reopen is allowed above the cap of review rounds
  without a go-ahead. `lot approve` refuses a reopened lot before the host is asked, then until an approving
  reviewer round at or after the reopen round exists, then when the tree moved since that round and neither
  `lot verify` nor a later round covers it. `lot status` prints `(reopened: <why>)` on its state line and
  `--json` carries `reopened { at, reason, number, head, round }` while the lot is reopened (the key is absent
  otherwise). A landed lot whose checks failed names the reopen station in its `next` line.
- A station end and a commit of the lot are refused, naming the read, while something the frozen-test check needs
  cannot be read (git, the tdd ledger, the `package.json` at the top of the lot's worktree): whether a frozen test
  changed is not known. Repair what the line names, then end the station or commit again. A station end also refuses
  when it cannot read its own tree or ledger. When the check can read all it needs but cannot settle (another ledger
  and no changed test file, another ledger with a test-writer station open, no ledger count recorded, the tree and the
  ledger both lost, the worktree gone, a damaged line in `events.jsonl`), an end
  goes on with one `!` line and records the reason in its event. A commit prints that line under the hook's tdd step,
  whatever the step answers, and records nothing: the next station end covers it.
- The host loop: `lot start -> lot wait -> (lot answer -> lot wait)* -> lot result`. Every output names the exact
  next command with the lot's full name, and the exit code says what the host does next (section below). Every
  answer of `status`, `wait`, `answer`, `result` and `stop` goes to standard output, whatever its exit code; only
  a usage error or a refusal (exit 2), and an answer hook that threw (exit 1 of `answer`), go to standard error.
  `inbox` follows the same rule (its exit 1, nothing waits, is an answer). `lot start` stays outside it: a
  refused start (exit 2) or a failed one (exit 1, the lot `failed`) is an error on standard error, naming the lot
  and its next command. The answer line of a caller's question carries no `--by` (it defaults to `caller`); a person's names
  `--by <who>`.
- One writer prints every result of `lot`, `inbox`, `tdd` and `handover`. A result goes to standard output when it
  exits 0 or is an answer: a lot's state from `status`, `wait` or `result` (including a damaged lot, exit 6), a
  forecast's verdict, or `inbox` with nothing waiting. Every other exit goes to standard error, so redirecting
  standard output never hides a refusal. A `lot forecast` whose record could not be written is a failure on standard
  error, never confused with the conflict verdict that shares its exit 1. The writer sets the exit code first,
  flushes what the process has already queued, and then writes the result whole. A reader that closes the pipe
  (`| head`) stops the writing without a crash line, and the exit code is kept. Read the exit code: a pipe such as
  `| tail` reports the last command's exit, not the verb's.
- The cli floor guards `lot`, `tdd` and `handover`. Its refusal names the fix: `npm install` in the package's
  folder, or, from a linked worktree, the repository's own cli from its main checkout
  (`cd <main> && npx --no-install dialecte <command> …`).
- `dialecte lot wait <id> [--timeout <seconds>] [--json]` returns the status as soon as the lot needs someone:
  exit 0 `ready` or `committed`, 1 `failed` or `canceled`, 3 `input-required` (at once, every time, costing
  nothing), 4 when the last transition is a limit (run again), 5 when `--timeout` is reached while the lot still
  works. A real lot is looked at every second, by a stat of its folders and of the registry, and read again only
  when one changed, nothing written; on a terminal a `waiting <name> (<state>,
  <elapsed>)` line refreshes (never under `--json`). A simulated lot is played up to its next blocking point; one
  with nothing left to play (no `scenario.json`, or every step played) never waits: it answers its state at once,
  as `lot result` does (a working lot: exit 5), whatever `--timeout`. A damaged lot answers at once with exit 6,
  as `lot status` prints it.
- `dialecte lot answer <id> <question> "<answer>" [--by <who>] [--json]` records the answer to an open question
  once, then prints the status with `next: dialecte lot wait <name>`. The answer is one line; a question with
  options takes one of them (compared trimmed, case-folded, recorded as the option is written); the same answer
  again is `already`, another one is refused. A person's question needs `--by <who>` (not `caller`); a caller's
  defaults to `caller`. `--by` is one line, not empty, checked before the lot is read (exit 2 naming `--by`).
  A refusal's text form escapes the options, answer and `--by` it quotes (a line feed in them prints as
  `\u{a}`, the refusal stays one line); `--json` carries them as stored. A damaged lot takes no answer (exit 2,
  naming the lot, its damage and the stop to run; nothing written).
- `dialecte lot result <id> [--json]` never blocks and writes nothing. A `ready` or `committed` lot exits 0 with
  `{ lot, state, handover: { name, folder, state, card, show, run }, worktree, branch, questions, simulated }`:
  the card is the one `handover show --json` computes, `handover.state` the hand-over's own state read from git
  (`committed` once its lots are committed, even before the registry says so), `questions` the answered ones
  (`{ id, text, answer, by }`); a simulated lot's `handover` is `{ simulated: true }`, nothing to show or run.
  `failed` and `canceled` exit 1 with `{ state, reason, at, position }` of the last transition, `input-required`
  exits 3 with the open questions, `working` exits 5, a damaged lot exits 6 (as `lot status` prints it). The text
  form prints agent text escaped.
- `dialecte lot stop <id> --reason <text> [--by <who>] [--json]` ends a lot. A `committed` lot is refused
  (exit 2). A pending hand-over is abandoned first, as `handover abandon` does (`abandoned.json`, the registry
  entry `abandoned`, the lock released when it names that hand-over); while its run is in progress, or once it is
  committed, the stop is refused (exit 2) and publishes nothing. Then a `canceled` transition (cause `stop`, the
  reason, `--by` or `caller`), and the registry is read once more: a hand-over registered meanwhile is abandoned
  at once. A lot already `canceled` exits 0 writing nothing; one whose entry is still `pending` (a crash inside an
  earlier stop) is repaired. It moves no worktree and deletes nothing; `lot close` and `worktree prune` let the
  worktree go once the lot is canceled. The reason and `--by` are one line, not empty (exit 2). A damaged lot is
  stopped by moving its folder aside, never deleted and nothing written into its broken records first: to
  `<git common folder>/dialecte-lots-aside/<name>` (`-2`, `-3`, ... appended when the name is taken, an empty
  folder included), with a `stopped.json` (`reason`, `by`, `at`, `damage`) inside the moved folder (a lot folder
  that is a symbolic link: the link is moved, never its target, and the record is `<aside name>.stopped.json`
  beside it). It prints `stopped <name>: damaged (<reason>); its folder is now <path>` (`{ schema, lot, state:
  "moved-aside", damage, folder }` with `--json`). Its index stays claimed, its worktree and branch stay; refused
  (exit 2, nothing moved) while a live run marker holds the folder or a pending registry entry names it (first:
  `handover abandon <entry>`); a stop that finds the folder gone (another stop moved it) says `no lot <id>`. A lot
  damaged after the stop answers damaged (exit 6), a lot gone answers no lot (exit 2), the stop's lines first in
  the text form. Until it is moved aside, a damaged lot holds its paths: the scope of its `brief.json` when that
  reads as a list of texts, else every path, so `lot start` refuses an overlap with it (`overlap with <name>
  (damaged: <reason>): ...`, or `its scope cannot be read: it holds every path`); one whose identity reads
  simulated holds none.
- `dialecte lot start --simulate <scenario>` starts a simulated lot that plays one of the scenarios (`ready`,
  `question`, `person`, `two-questions`, `limit`, `failure`, `slow`) under `lot wait`, publishing the records a
  real run would: it writes only its lot folder, one line of the store list and one index claim, never a branch,
  a worktree or a registry entry, and never blocks a real lot. A host proves its loop on it before a real run.
  With `--dry-run` it is the dry run of that simulated start: exit 0, the findings a real start would refuse for
  listed (`wouldRefuse` in JSON, `worktree: null`), no worktree named, and `next` the same start with
  `--simulate <scenario>`; nothing claimed or written.

- `dialecte lot exempt <reason>`, `lot accept <case> <reason>`, `lot revised <case|file|glob> <reason>`,
  `lot gone <file|glob> <reason>` write the lot declaration `.dialecte/lot.json` at the package root (the
  nearest package.json above the current folder) as tab-indented JSON, keeping what it holds; the same
  case (or file) again replaces its reason. `accept` needs a case `<file>::<name>`; `gone <file|glob>` writes
  `"gone": [{ "file": "<file or glob>", "reason": "..." }]` and takes no case (a case is the retirement below).
- An `accept` needs engine evidence for the case at its hash now, read in this order: a round red (a throwaway on `round-<k>` whose red holds the case: `round-<k>`), the lot
  base's verdict of `tdd red` (the case passes on the lot base: its reason is written `existing behaviour (passes on
  the lot base): <reason>`), a person's accept (`lot accept <case> <reason> --by <who> --lot <lot>`, run from the main
  checkout of the lot's repository) on a case with no red receipt. A case with a red receipt is refused: it can be
  proven, and an edited test goes back to the test station (`lot station <lot> start test-writer --step <n>`, `lot revised`,
  `tdd red`). A person's accept never counts for a case with a red receipt, so `lot accept --by` refuses it before
  writing anything (exit 2) and names the case's route: none when it is proven, `tdd green` for a red at the case as
  it is now, else putting the test file back as its red froze it, or the test station's `lot revised` then `tdd red`
  (an edit of the test that makes it fail when it passes on the lot base too, or, for a guard by nature, a person's
  `lot voided`). Without any, outside the lot's own worktree, or `--by` from a linked worktree, from
  another repository, or by an orchestrator, a lot session or a station, it is refused, nothing written. A `lot
  revised` runs only in the lot's worktree while a test-writer station of the lot runs (`lot station <lot> start
  test-writer --step <n>`): otherwise it is refused naming the running station, or, on a waiting, ready or closed
  lot, the route its state takes (the answers of its open questions, a start that reopens a landed lot, a stop then a
  fresh lot, or none on a lot no station starts on). Each verb also appends its evidence to the lot
  store (`accepts.jsonl`, `revisions.jsonl` under the git folder): an entry of `lot.json` counts only with its store
  line, still holding now; a hand-written entry is shown on its case's line and never counted by `tdd red`, `green`,
  `status`, the gate, the commit hook or the card.
- `lot gone <case> <reason> --by <who> --lot <lot>` is a person's retirement of the red of a case that left its test
  file (a case renamed after a wrong first test form leaves its first red orphaned: `tdd green` refuses it, nothing
  carries it). It runs from the main checkout of the lot's repository, from a person (never an orchestrator, a lot
  session or a station), and appends one `retired` line to the lot store's `retirements.jsonl` (the case, the red it
  retires, who, why and when); the ledger and `.dialecte/lot.json` are not rewritten. Without `--by` it is refused,
  naming the line a person runs. It is refused (exit 2, nothing written) when the case holds no red receipt in the
  lot, its newest red is retired already, or the case is still in its test file (put it right instead; when its red
  no longer stands for the case, a person voids it with `lot voided`); a lot file, a
  ledger, a changed test file that lists no case (it fails to load in any project) or a listing run that cannot be
  read is exit 1. A retirement is append-only: `lot gone --remove` never
  drops it.
- `lot voided <case> <reason> --by <who> --lot <lot>` is a person's void of the red of a case that is still in its test
  file: a red that proves nothing, or one that was true once and no longer stands for the case. Signed and run as
  `lot gone <case>`, it appends the same kind of line to `retirements.jsonl`, so every receipt of the case written up
  to then is skipped and the case reads as never run. Run `tdd red` next: it proves the case again, or finds that it
  passes on the lot base, and `lot accept` can then record it; or a person accepts it (`lot accept --by`), which needs
  no run. `tdd red` carries no red back to a voided case from an earlier title of a `lot moved` entry, nor past it to a
  later one. A case that left its test file, or whose file left the change, is `lot gone`'s.
- `lot accept --remove <case>`, `lot revised --remove <case|file|glob>`, `lot gone --remove <file|glob>` drop the
  entry written exactly so, keeping the rest (a list left empty leaves the file). An entry its list does not hold is
  refused, naming the closest entries, nothing written. A receipt only exempts, so removing one makes `tdd` and the
  gate stricter: receipts never need a hand edit.
- `lot moved <case> <case> <reason>` or `lot moved <file> <file|glob> <reason>` declares a case of the lot moved by a
  split or a rename after its red. `tdd red` carries the earlier label's red under the new one (flag `moved`) when the
  case's test call is the one that red froze; the next `tdd green` proves it as any red. A call changed in the move,
  or an earlier case with no red, is refused, unless the new case is declared revised or holds its own accept: that
  earlier case is then skipped. The file form covers a whole split, the cases keeping their names.
  `lot moved --remove <from> <to>` drops one.
- `dialecte lot mutation <off|changed|audit|gate>` writes the lot's mutation switch (`"mutation"`, no
  reason). Without it, `dialecte mutants run` mutates the changed lines when the lot's diff touches the
  declared scope and nothing otherwise; `audit` mutates the whole scope; `gate` runs as `changed`.
- `dialecte lot standard <id|folder> consulted <note> | not-consulted <reason> | outside <note>` writes
  `<folder>/standard.json` (`{ state, note, at }`, the note's words joined by single spaces) for the card's
  `standard` line; `outside` records that the lot's asks were answered outside the documents, with
  `confirmed: false` (only an ask's own note sets it true). The line references of what was read stay in the
  findings ledger. Another state, or no note, is a usage error (exit 2); a folder inside a repository is refused as
  below.
- `dialecte lot finding`, `decide`, `snapshot`, `choice`, `delta` and `verify` keep a lot's review rounds in its
  lot folder, or in a hand-over folder (`_commit-plan/<topic>-<date>/`) that stays outside every repository:
  each refuses any other folder inside a git work tree or a git folder (`.git/`, a bare repository). `--` ends the options: the
  words after it are taken as they are, so a finding or a reason may start with `--`. Each writes its file
  whole (a temporary file renamed over it), so a reader never sees half a ledger.
  - `lot finding <id|folder> --round <n> --severity <blocking|should-fix|nit> --at <file:line> <finding>`
    appends the row `| R<n>-<k> | <n> | <severity> | <file:line> | <finding> | open |` to
    `<folder>/findings-ledger.md` (the folder, the file and its table made when absent; k one past the
    highest of the round). A `|` is written `\|`; a line break is refused. A hand-written ledger keeps
    every other byte. A round above the cap without its go-ahead is refused (exit 2, nothing written); the
    independent review's rounds (one past the last snapshot round per independent pass) are allowed.
  - `lot decide <id|folder> <finding> <state>` rewrites that row's state cell: `open`, `fix-to-verify`,
    `fixed <round> [note] --by <who>` (a round after the one that raised it, signed by a person or the orchestrator,
    from the main checkout), `accepted <reason>`, `logged <where>`.
    An id not in the ledger is refused, naming the ids it holds. `fixed <n>` names a snapshot round of the folder
    or one of the independent rounds after the last one: any other round is refused (exit 2) naming the rounds the
    folder holds, and a ledger row naming such a round is flagged `fixed <n> (no such round)` on the card's review
    line.
  - `lot choice <id|folder> --by <who> <decision>` appends `| <decision> | <who> | <yyyy-mm-dd> |` to
    `<folder>/decisions.md` (made with its title and table when absent): a decision made outside the
    findings ledger, the user's above all. A `|` is written `\|`; an empty `--by`, a line break, or more
    than one decision word (quote it) is refused. A decision the go-ahead reader would read as a beyond-cap
    go-ahead is refused (exit 2): only `lot snapshot --beyond-cap` writes one.
  - `lot snapshot <id|folder> --round <n>` copies every file `git status --porcelain -z
    --untracked-files=all` lists at the worktree root (the old path of a rename included) to
    `round-<n>/` at its repository-relative path - bytes, mode, a symlink as a symlink; a path gone from
    disk (or now a folder) that HEAD holds goes in `round-<n>.deleted`, NUL-separated, sorted; HEAD in
    `round-<n>.base`. An existing round, an untracked nested repository and a submodule (a gitlink in the
    index or at HEAD) are refused; a run that
    stops part-way leaves only `.partial` names, which the next run removes. `.dialecte/lot.json` is
    never part of it. `round-<n>.state` (`{ "schema": 1, "at", "stateHash" }`, the worktree's state hash)
    is written and renamed with the others. The risk class is derived again from the diff first, and appended
    to `risk.jsonl` only when the snapshot goes ahead (a refused snapshot writes nothing); the cap is the
    rounds of the higher of the effort's class and that class (low or light 1,
    medium 2, high 3; the effort is the last `lot risk --effort` line, else the lot's), and a class above the
    effort prints `! risk class now high (src/cleanup.ts:2: rmSync): cap 3`. With no effort recorded the cap
    is 1 and a later round is refused, exit 2, naming `dialecte lot risk <folder> --effort low|medium|high --by
    <who>`. A round above the cap of an effort is refused, exit 2, naming what set the cap (`(effort medium)`,
    or `(effort medium, risk class high)` when a class raised it) and `dialecte lot snapshot <folder>
    --round <n> --beyond-cap --by <who> --reason <text>`. With them the row `| round <n> beyond the cap of
    <cap>: <reason> | <who> | <day> |` goes to `decisions.md` first, then the snapshot (a retry finds the
    row of that round and adds none; once it stands, the plain `--round <n>` takes the round too). `--beyond-cap` within the cap, `--by` or `--reason` without it or
    blank, and a `--by` or `--reason` holding a forbidden word (`lot snapshot: --by holds a forbidden word:
    nothing written`, the word never printed) are refused, exit 2, nothing written; an existing round
    stays exit 1. In a store lot's folder, `--beyond-cap --by` is a person's signature: it runs from the main checkout
    of the lot's repository and never names an orchestrator, a lot session or a station (exit 2, nothing written);
    the same holds for a `lot risk --effort` that raises the cap. A
    snapshot of a store lot is also refused (exit 2, nothing written) while uncommitted test code or production changed
    after the lot's last station end outside any station, naming each file, the route (undo each change, take the
    snapshot again) and the station that writes each kind, when the walk next names it, or while a merge or rebase is in
    progress; this is checked after the open edit station and before the risk derivation and the cap. A lot with no end
    yet is not checked, silently; when the last end's tree is lost (none recorded, or git no longer holds it), or a line
    of `events.jsonl` cannot be read and nothing is listed, the snapshot is taken with one `!` line naming why. A damaged
    store lot is checked like any other. A git read of the worktree that fails stops the snapshot (exit 1, nothing
    written).
  - `lot verify <id|folder> --by <who> --note <text>`, run from the main checkout of the lot's repository, appends `{ schema: 1,
    at, by, note, state }` to `<folder>/verify.jsonl` in one write, `state` the worktree's state hash: the
    late fixes of that tree verified (the card's `late fixes` line, the `verify` guard). One later change
    needs a new verify. Exit 0 recorded; 2 for `--by` or `--note` missing, blank or not one line, a
    forbidden word in either, a run in another work tree than the lot identity's worktree (both named), or
    no snapshot yet (nothing is late), nothing written; 1 outside a git work tree, or a line over the event
    line limit.
  - `review.jsonl` in the folder holds the review's public rows, what a change request may show, derived and written
    whole by `lot finding`, `lot decide`, `lot verify` and a `reviewer` / `independent-reviewer` `lot station end`:
    a `finding` row per ledger row (`id`, `round`, `severity` blocking / should-fix / nit, `file`, `state` open /
    fix-to-verify / fixed / accepted / logged, `closedBy: { round }` for fixed), then a `verdict` row per review by
    time (`by: { kind: "station", station, round }` with the `vendor` and `model` its end or start gave, or
    `by: { kind: "verify", name }` with verdict `verified`). Never a finding's text, a note, a reason or a where; a
    `file` only when the lot's worktree or base holds it; a cell the parser cannot read is left out. A record not
    written adds `! review.jsonl not written: <reason>`, the verb's own write standing.
  - `lot delta <id|folder> --round <n> [--worktree] [--json]` (n ≥ 2) prints, for each file of
    `round-<n-1>/`, of `round-<n-1>.deleted` or of the worktree's status, what changed since round n-1,
    in the form that fits where the file is: the snapshot copy against the worktree file (or
    `/dev/null` when it is gone), `/dev/null` against a file deleted then and back now or new and absent
    from the base, `git diff HEAD` for a file round n-1 had at the base. Files unchanged since round n-1
    are left out; colour, external diff and textconv settings never apply. It refuses when HEAD moved
    since `round-<n-1>.base`, and refuses a nested repository or a submodule as `lot snapshot` does. `--worktree` adds a throwaway worktree on the branch
    `<lot branch>-round-<n-1>` from the lot's branch tip, in `.worktrees/<index>-<repository>-<branch
    tail>-round-<n-1>` with the lot's own index when its worktree is numbered (no new claim; else the
    workspace's next): the deletions applied with `git rm
    --pathspec-from-file`, then `round-<n-1>/` copied over, so a new test can run on the old code; it
    prints its path and the removal command with its absolute `cd`. The lot's worktree is never
    changed. Its `node_modules` comes from the pool, or a copy, as for `worktree add`.
  - `lot close <hand-over name|index>... [--json]` closes finished lots: for each hand-over of the registry
    named (by its name or its worktree's index) whose state is `committed` or `abandoned`, its worktree (the
    path the registry entry holds) is closed: every decision first, for every argument with every rule, its
    own state and branch included (one worktree reached by several names or indexes closes only when every
    one of them may close, and then once, the other arguments answered "the same worktree as ..."; when one
    keeps it, every one of them is kept, each line with the reason), its
    `node_modules` read against the lockfile where it is; then the links of its `node_modules`
    made absolute where they are, the worktree moved to the trash (`.worktrees/_trash/`, by
    `git worktree move`), its `node_modules` parked in the pool (`.worktrees/_pool-<repository>-<n>`) from
    there, its caches (`.vite`, `.cache`) sent to their own `_trash/` entries, and last the trashed worktree
    removed in the background by `git worktree remove` without `--force`: git refuses a worktree written into
    since the check, which then stays registered in `.worktrees/_trash/` for you to look at (one line says so
    when something closed). Paths are compared by their real path as spelled on disk (a path typed in another
    case on a case-insensitive volume matches). Before the move, the lot's final record is kept: the card line
    of its `cards.log` (the one `handover run` wrote when it committed; else a recomputed one, marked
    `recomputed`), read back and parsed, then a `removing` line naming the worktree,
    its branch and the branch tip; after the move a `removed` line says `trashed` or `kept`. Kept also, with
    why: `final record not kept: <reason>` when the record cannot be written or read back, and `the lot's
    commit is not known` (with where to look and how to remove the worktree by hand) when a committed lot's
    commit can be found neither among its lot commits, its `landing.json` head, its `landed.json` tip nor in the
    worktree's hook record (read only when no other committed hand-over shares the worktree). Every other hand-over of the worktree gets its card line
    too, `head` its last lot commit or `null`. Kept,
    with why and nothing done for that hand-over: first, a worktree a lot of the repository's store names
    (by real path) while the lot is not `committed` nor `canceled`, reason `lot <full name> <state>` (the
    store read once, files only). Before any decision, the landing of every lot the arguments reach is read: the lot
    an argument names (a lot id, name or index, with no registry entry needed), the lot an entry registers, and the
    open lots naming an entry's worktree and branch. A lot is merged when its tip is on the base branch, when its change
    request merged (the host is asked for every lot close reads, pushed by `lot land` or not: the one `landing.json`
    names, else the newest change request of its branch whose head the branch reached since the lot was created, so one
    opened by hand counts, its branch deleted on origin after the merge or not, and a branch name reused by a new lot
    never takes an older lot's change request), or when its work is
    contained in `origin/<base>` (a squash merge read offline). A merged lot gets its landed fact
    (`<lot folder>/landed.json`), reads `committed` everywhere from then on, files only, and its pending entry is
    committed (a lot with none closes as the lot itself: no registry entry is made); every outcome reaching it carries
    the line `landed on <base> at <commit>: <how>` (under the outcome's line, indented; `landed` in `--json`). A lot
    argument that is open is kept with `lot <name> <state>: <why>` (its work not in the base, the commits it holds
    since part of it landed, its change request closed, or the host's silence); a canceled lot closes, its landing never
    read; a lot whose branch and worktree are both gone reads its landing from the head of its final card line (its
    own, or a hand-over's on its branch whose registry entry names its worktree and index), written since the lot
    was made. An argument that names nothing is listed (exit 2) and the others still close. A hand-over
    still `pending`; its worktree is the main
    checkout (never parked, moved or trashed); no registered worktree at that path (closed already, or one
    in the trash or the pool: never a target again); a worktree on another branch than the hand-over's
    (both branches named: it holds other work now); a `locked` worktree (`git worktree lock`); another
    hand-over registered for the same worktree that is neither `committed` nor `abandoned` (named); a mutation
    run started from it that still runs or died before reporting; `lot close` itself run from inside it
    (run it from another folder); a process whose working folder is in it;
    the processes not known (`lsof` failed or took longer than 20 s); a link from outside the worktree
    pointing into it (`the link <path> points to it`: the links directly in the workspace, `.worktrees/`,
    `_commit-plan/` and the scratch roots, and those in `node_modules/` and `node_modules/@*/` of every
    worktree and main checkout of the workspace's repositories, read once per call; the worktree's own links
    never count); a `dirty` worktree (anything
    `git status --porcelain --untracked-files=normal` lists, untracked files included whatever
    `status.showUntrackedFiles` says); a landed lot whose branch holds commits beyond its landed tip and its cut
    (`<n> commit(s) made since its landing: <commits>`); a commit its removal would lose
    (`<n> commit(s) its removal would lose: <commits>`): the worktree's HEAD and HEAD reflog go with it, so a commit
    only they reach - made on a detached HEAD, even with the branch checked out again - keeps it, unless a surviving
    branch tip or branch reflog, a tag, a landed tip or a remote-tracking ref holds it, or holds the same change at the
    same place (a commit whose `diff-tree -p` text, its `index` lines left out, is the same: paths, modes, hunk headers
    with their line numbers, every line; a rebase that shifted the lines is no twin, and a merge, a root or an empty
    commit is never held by its change). The check runs with or
    without a base branch. The branch and its reflog stay: a commit reset or rebased away from the branch is held by
    that reflog, and the worktree closes with the line `<commits>: dropped from the branch, kept in its reflog until
    git's reflog expiry (gc.reflogExpireUnreachable)` under its closed line - removing the worktree does not shorten
    that clock, the HEAD reflog had the same expiry; ignored files its removal would delete that nothing else holds (`ignored files git worktree
    remove would delete: .env`, the first three named past three): rebuilt folders (`node_modules/`, `dist/`,
    the VitePress caches, the hooks folder, the `dialecte.rebuiltIgnored` folders, the coverage outDir read from the
    main checkout's package, a nested `node_modules` beside its own `package.json`, `.venv/`, `.pytest_cache/`), `.DS_Store`, the
    `.dialecte/lot` link, a `.dialecte/lot.json` that is empty, byte-equal to the one archived by a
    committed hand-over of this worktree, or the landed lot's own (its `.dialecte/lot` link pointing to the lot's
    folder, which holds `landed.json`: archived there as `lot.json` before the move), and files byte-equal, mode included, to the same path in the main
    checkout go; anything else keeps it, `.dialecte/notes.md` included. The branch is never touched (`worktree prune` still lists the merged
    ones). Each line names the folder it moved and where `node_modules` went (`closed  <name>: 0007-cli-x;
    node_modules pooled in _pool-cli-1`, or `trashed: <why it was not parked>`); a failure part-way keeps
    that hand-over with the error and what was already moved, the others go on. A hand-over it closes gets
    `closed` (the time) on its registry entry; closing it again prints `<name> already closed`, nothing
    decided nor moved (an entry without it, a worktree removed by hand, is still kept: `nothing to close`), but the
    landing of its lot is still read: a lot closed without a landed fact (an older cli, or a squash main edited
    again) gets it when the host proves the merge, its `landed on ...` line under `already closed`. A registry
    `committed` alone never proves a merge: `handover run` writes it before anything reaches the base.
    Exit 0 when every named hand-over closed (or was already closed), 1 when one was kept, 2 for a name or
    index the registry does not hold (then nothing is closed); `--json` prints
    `[{ handover, closed: true, already?: true, landed? } | { handover, kept, landed? }]`.
  - `lot prune [<id>...] [--feature <name>] [--all] [--yes] [--json]` removes what a committed or canceled lot
    leaves behind, each item on its own proof. It reaches the lots named by id, else the lots of `--feature` in
    every store of the store list, else every lot of every store (`--all`), else every lot of the store of the
    folder it runs from; ids, `--feature` and `--all` exclude each other. It fetches each repository's base branch
    first, as `lot close` does. Per lot it prints one line (`<lot> (<state>, <landing>)`, `simulated: never
    removed` for a simulated lot) and one line per item:
    - its worktree, decided by the same proof as `lot close` (kept with why);
    - its review throwaways: the ones a step recorded (`throwaway-add`, on a `<lot branch>-round-<n>` branch with
      its `.base`), and the hand-made ones (a worktree no lot and no registry entry names, cut at a commit of the
      lot, its creation commit read from its branch's oldest reflog entry, with no commit of its own the lot never
      took). One goes when every path it changed is held by a commit; else it is kept, `<n> path(s) held nowhere,
      first: <path>`. Any other worktree is not the lot's and is not listed;
    - its branch and its throwaways' branches (a waiting one, parked in the trash, matched by its name and its
      tip; one deleted and recreated since is `not matched: recreated since`). A branch is kept while it is the
      base branch, the branch the main checkout is on, an open lot's branch, the stack parent of an open lot (or of
      a lot whose stack cannot be read), a pending hand-over's or a stash's, and while deleting it would lose a
      commit: `<n> commit(s) its removal would lose: <commits>` (a canceled lot's line adds `to delete it anyway:
      cd <main> && git branch -D <branch>`). A branch a worktree checks out goes `after` that worktree when the
      worktree goes too, else is kept `checked out in <path>`.

    An open lot's items are kept, `lot <name> <state>`. A lot whose worktree is gone and whose landing is not
    proven is listed stale: `stale: worktree gone, still <state>: <why>; if its work is abandoned: dialecte lot
    stop <lot>`. A landed lot's line says `, worktree gone` when its worktree went, and `landed tip <tip> gone`
    when the tip it landed is no longer in the repository.

    Without `--yes` it prints the plan and moves nothing. `--yes` acts in order: worktrees (closed as `lot close`
    closes them: final record, removing line, trash, removed line), then throwaways, then branches, each proof read
    again at the move. A throwaway is proved again before its move and again on the trashed folder before git's
    background removal starts; a change made in between keeps it in the trash (`left in the trash`). A branch's tip,
    the worktree list and the stacks are read again right before its delete, and the branch is deleted at the tip
    proved only (`git update-ref -d <ref> <tip>`, its config section removed): a tip that moved is kept with git's
    message, a branch still parked in the trash is listed `waiting for the trash: <trashed>`. Each item line ends
    with its outcome: `removed (<trash path>)`, `kept (<why>)` or `waiting ...`. Worktrees git refused to delete
    from the trash, registered there longer than ten minutes, are listed under `refused trash deletion: <worktree>`
    with their `git status` and the command (`cd <main> && git worktree remove --force <worktree>`). A throwaway its
    second proof left in the trash is listed under `left in the trash by its proof: <worktree>: <why>` with its
    `git status` and the command that moves it back (`cd <main> && git worktree move <worktree> <where it was>`),
    never with the forced removal: it holds what no commit holds.

    A git read an item's decision rests on (the stashes, a branch's commits or reflog, a hand-made throwaway's
    reflog) that fails keeps the item with `could not read <what>: <git's error>`: it never reads as empty. Right
    before a branch's delete its loss is read again alone, so a branch another run deleted since the plan cannot
    leave this one holding the only copy of a commit.

    What `--yes` cannot take back: a throwaway's `--force` removal starts right after its second proof, so a file
    written into it in that moment goes with it. A deleted branch is restorable with `git branch <branch> <tip>`
    (its `removing` line in `cards.log` holds the tip) until git's garbage collection drops the commits; its upstream
    config (`branch.<branch>.*`) is not restored.

    Exit 0 when the plan is printed or every item meant to go went (one another run removed since the plan, `gone
    since the plan`, included), 1 when an act kept one, 2 for a usage error or an id that names no lot, or a lot in
    more than one store (nothing done). `--json` prints `{ lots: [{ lot, state, landing, simulated,
    stale?, items: [{ item, name, decision: { go } | { after } | { kept }, outcome?: { removed } | { kept } |
    { waiting } }] }], refused: [{ worktree, status, command, left? }] }`.
- Recording a lot. Every record below is appended to a file, never rewritten; a reader skips a half line and a line
  it cannot parse, and counts them.
  - `dialecte lot station <id> start <station> [flags]` and `lot station <id> end <station> --run <run> [flags]`
    append one station event to the lot's `events.jsonl` (`by: host`): the host says which station ran, with
    which step, round, attempt, agent, vendor, model, tier, effort, session and skills (`--skill` seen,
    `--skill-asked` asked by the brief), and, at its end, tokens (`--tokens-in`, `--tokens-out`,
    `--tokens-cache-read`, `--tokens-cache-write`, `--tokens-total`), `--money <amount> <currency>`,
    `--duration`, `--exit`, `--verdict` and `--suite <name>=<runs>` for suites the agent ran itself. A `start`
    needs only the station and an `end` only its run; a field nobody gave stays unknown. `start` answers a `run` and the `end` command to
    run (with its words as `--verdict <approve|fix-then-repass>`, `<approve|back>` for the test-reviewer, for a judging station); `end` names its run with `--run <run>`; it takes its start's step, round and attempt and names none, and another station's run is refused. `--event <id>` makes a retry safe: the same id
    with the same fields answers the first event (`already`) and writes nothing, other fields are refused.
    `start` is refused on a committed, canceled or failed lot, `end` is accepted in every state. A `start` of
    `reviewer`, `fixer` or `adjudicator` needs `--round <n>`, checked against the lot's rounds (exit 2, nothing
    written): a reviewer takes the highest snapshot round, a fixer or an adjudicator the highest reviewed round after
    a completed reviewer run of it; a round run already is refused (a `failed` or `limit` run restarts while the
    round has no completed run of the station), an
    adjudicator needs the fixer's disagreement, and a round above the cap needs its go-ahead (the independent
    review's rounds are allowed). A repeated `--event` answers its first event; an `end` is refused for a missing `--run`, a run of another station, a step, round or attempt given at an end, a word outside its station's row, a judging station (`test-reviewer`, `reviewer`, `independent-reviewer`) without a word or a non-zero `--exit`, or a word other than `failed` or `limit` with a non-zero `--exit`. An `end`
    records `stateHash`, the state hash of the lot's worktree, and `stateTree`, the git tree id it is the sha256 of
    (both left out when the worktree cannot be read; a retry compares neither): a check the station ran on that tree inside its run counts for its claim. The station
    names `shared` and `outside` are the report's own labels and are refused. A `start` records `stateHash` and
    `stateTree` too, what the station's own writes are compared with. A `start` of any
    station is refused (exit 2, nothing written) while uncommitted test code or production changed after the last `end`
    (its `stateTree` against the tree now), outside any station; markdown outside test code is free, deletions are not
    counted. A station that writes every listed kind (test-writer test code, implementer and implementer-strong
    production, fixer both) prints the files and the route to make the change inside itself; any other start prints the
    files, the route (undo each change, start again) and, per kind, the station that writes it, when the walk next
    names it (before the first snapshot test-writer or implementer, after it the fixer). A merge or rebase in progress is refused (finish and
    commit it first). A lot with no end yet is not checked, silently. When the last end's tree is
    lost (none recorded, or git no longer holds it), or a line of `events.jsonl` cannot be read and nothing is listed,
    the start goes on with one `!` line naming why, and its event records that reason (`unchecked`, also under `--json`;
    no request sets it). A read the start checks need that fails refuses the start (exit 2, nothing written), naming the
    read and the route. An `end` is refused the same way when it cannot read the tree or the ledger it hands over, or
    what the frozen-test check reads; when that check cannot be settled, the end goes on with one `!` line and records
    `unchecked`. An `end` is also refused while the station wrote a file it may not write since its start: a
    test-writer production that is not a stub or a type, an implementer test code, a review station anything (a gate
    generator's output is not counted). When that cannot be settled it prints a `!` line of its own; `--json` holds the
    printed lines as `uncheckedLines`, only when `unchecked` is there. `lot station <id> --from
    <file.json>` takes the same fields as one JSON object, plus `phase` (`start` or `end`); an unknown key
    is refused, every fault at once. A line over 4,096 bytes is refused. Exit 1 when the event cannot be written, 2
    for a usage error or a refusal.
  - The `runner` field of a station event is the attestation of a run the runner made: the session, the agent and
    the start time of the running process, and on an end that carries a word, where the word came from. `lot station`
    accepts, checks and records it when a runner passes it in process. On every end of a run on the agent the runner
    also records how many prompts, answers and cancels readers of the relay sent, and whether the tokens are exact or a
    lower bound; a `--fallback print` run carries no `runner` field. No word, flag or `--from` file can carry it (a
    `--from` file holding `runner` is refused with `runner is written by the runner, not by a request`, not as an
    unknown key). A test that drives a judging station uses the `attestedStation` fixture instead.
  - Step events: the cli writes `step.start` and `step.end` events (`by: cli`) into the lot's `events.jsonl` for
    `gate --fast`, `--full`, `--release` and `--hook`, `contrib`, `tdd red`, `tdd green`, `mutants run`,
    `handover run` (real and rehearsal), `lot delta --worktree` and `worktree add`: the step, whether it is heavy,
    its exit, its time, whether a gate reused records, and per gate step its status, counts, time and selection. A
    step in a worktree that links no lot, or none matching, writes nothing. The `step.end` of `tdd red` and
    `tdd green` carries `stateHash`, the worktree's state hash after the run (computed only in a lot); a `tdd green` that named a test file or a case also carries `narrowed: true`; a `tdd green` in a lot also carries `judged`, its judged key and declared mark taken before the run (a station end carries `judgedKey`). A write that fails prints one
    `events: not recorded: <reason>` line and never changes the step's exit; a step killed after its start writes
    its end as interrupted where it can. Long lists are cut, failing parts first. A step run in a worktree whose
    link names a lot that lives elsewhere (a copied or moved worktree) is written to that lot as `step.foreign`.
  - `dialecte.stepEvents` in the cli's own `package.json` (`"stepEvents": 1`) tells a host that this cli writes step
    events. Each event notes the capability of the cli installed in the lot's worktree; a cli without it (an
    older release or source) writes none, so the report shows the step counts of such a lot as unknown rather
    than 0.
  - Heavy steps (`gate --full`, `--release`, `contrib`, `mutants run`, a rehearsal, a gate step the package
    declares heavy, and for the last only while that part runs) write a live marker in
    `<state folder>/dialecte/heavy/` (an absolute `$XDG_STATE_HOME`, else `~/.local/state`): the step, the lot, the
    worktree, the process and its start time. The step removes it at its end; a marker whose process is gone, or
    runs with another start time, is dead and ignored. A person's run outside any lot writes the marker too, and
    no event. This is how a host sees which heavy step runs now, and since when.
  - `dialecte lot report <id> [--json]` reads files only (no git, no process, nothing written) and prints one lot:
    its state, feature, effort, steps and rounds; per station run the agent, tier, model, tokens, time, suites
    and skills; totals for tokens (each field with how many stations did not report it, a lower bound when a
    total is not exact), money per currency (with how many stations reported none), and time (the lot's elapsed time as agents, cli steps, waiting for
    answers, waiting for the machine and the rest); the suites per step family with their counts, reuse and
    reruns, attributed to the station whose time holds the step (`shared` when several, `outside stations`
    when none, and always for the steps the orchestration runs; a step a person runs by hand during a
    station lands on that station); the heavy steps, the folders (worktree add, throwaways, trash), the review
    rounds from the findings ledger, the events counted (damaged, duplicates, unknown kinds) and the next
    command. The model column names the model that served a run of the command executor, with `(asked <model>)`
    behind it when it differs from the one its start set (`maker-gamma-5-5 (asked alpha)`). The agents line adds
    the cost index when some run has one: (input + output + cache write) times the weight of the asked tier
    (`fast` 1, `standard` 4, `strong` 16, `frontier` 48), only for a run served by the model set; a host run,
    or a run started without `--model`, has none. In `--json` each run holds `servedModel`, `served` (`asked`,
    `mixed`, `other` or `unknown`) and `costIndex`, each station and `totals` hold `costIndex`, and
    `costWeights` holds the weights used. A run whose runner saw a turn without usage or with a usage part left
    out, or a turn or a run that was cut short (interrupted, stalled, stopped, over budget or ended by an
    error), or a run of the command executor whose end holds no `runner`
    record (a `--fallback print` run), shows its tokens as a lower bound; a relay line names the runs a reader of the
    relay acted on. A number nobody reported is `unknown` in the text and `null` in `--json`, never 0. A step family
    reads unknown, with the reason, when the worktree's cli writes no step events, when a record of a step has no run
    in the events, or when nothing of the lot's steps left a trace. `dialecte lot report --feature <name>
    [--simulated] [--json]` gives one line per lot of the feature, in every store of the store list and the
    current folder, then the totals by station and by tier; simulated lots are counted apart and listed by
    `--simulated`; a lot whose folder is gone is listed from its `cards.log` line. Exit 1 when the feature names
    no lot, 2 for an unknown or ambiguous id.
  - `dialecte lot stats [--days <n>] [--json]` says what landed lots used. It counts the lots whose landed fact
    is dated within the last `<n>` days (30 by default), in every store of the store list and the current folder;
    it reads files only (no git, no process, nothing written) and runs from any folder. A row per risk class gives
    the median tokens and cost index over the lots whose totals are exact, with the lower bounds and unknowns
    counted beside it; a row per station gives its runs, tokens, index and time, with `≥ ` before the time when a
    run has none (`--json`: `untimed`, the number of such runs); a row per tier says how many of its runs were
    served as asked, mixed, by another model or unknown; the last rows give the reported money. A lot whose landed
    fact, own commits or events file cannot be read is left out, and a line counts such lots (`damaged`); a store
    that cannot be listed gets a line of its own (`unlisted`), and its lots are in no figure. A lot whose risk
    record cannot be read counts as class unknown. Unreadable event lines are skipped and counted
    (`skippedLines`): the lot's figures, and the station, tier and money sums it reaches, are then lower bounds
    (`≥`) or unknown; a row the lot shows no run for is not marked. Only station runs are counted: a session
    outside a station is not, and the text ends by saying so.
  - The hand-over card gains a `usage` row (tokens, agents, runs, agent time, and the report's command) when the
    hand-over folder is a lot folder holding a station event; `handover show --json` carries `usage`. A folder
    with no station event shows no row.
  - The card also gains a `reviews` row under the `usage` row when the lot's `events.jsonl` holds an end of a
    judging station: `reviews  <n> judging ends`, then `, each run by the runner` when every one carries `runner`,
    `· <k> by hand, before the runner rule` for the ends with a word of their own and no `runner`, and
    `· <r> runs ended failed or limit` for the runs that ended to be run again. `handover show --json` carries
    the counts as `stationReviews`; a lot with no judging end shows no row.
  - Under those rows the card prints one `not checked  <station> <start|end>, run <run>: <reason>` row for each
    station event that records `unchecked`, in the order the events are written, the reason whole (a narrow
    terminal wraps it under the value). `handover show --json` carries them as `uncheckedStations` (`station`,
    `phase`, `run`, `reason`); a lot with every station checked shows no row and no key.
  - `cards.log`, in `<git common folder>/dialecte-handover/`, one per repository: one JSON line per record,
    appended in one write, never rewritten, never rotated. A `card` line is a lot's final record: its hand-over
    card, usage and the times of its gate, tdd and hook records (a worktree's records go with it), written by
    `handover run` once a commit is recorded, or by `lot close` when none exists. A `removing` line is written
    before a worktree moves (its path, branch, branch tip and record times), a `removed` line after it (the same
    id; `trashed` or `kept`). A `removing` without its `removed` reads as unknown. The report reads these lines
    for lots whose worktree or folder is gone.
  - `dialecte lot export <id> <dir> [--json]` copies a lot folder to `<dir>/<full name>/`, `asks/` left out, links
    kept as links (one pointing outside the folder is named), with the lot's `cards.log` lines and registry
    entry added as `cards.log` and `registry.json`. It is refused (exit 2, nothing written) for an unknown or
    ambiguous id, for a `<dir>` inside a git work tree or a git folder, and when `<dir>/<full name>` exists.
    The copy is made into a temporary folder beside it and each file's size and checksum compared with the
    source's (`events.jsonl` as a prefix, since a running lot appends); a difference makes one more copy of
    that file, a second one removes the temporary folder and exits 1 naming the file; a match renames it. The
    source is never written; another run's temporary folder is named, never removed.

- `dialecte lot recap <id|folder>` prints the expandable part (`<details>`) as host markdown (its recap in `<details>`), from the
  records only: the commits of the lots (or `not committed yet`), the test cases the newest gate record of the
  current tree judged red then green, counted per test file, the gate and rules lines (and `mutation`), the
  lot's mutation runs (`Mutation`: each run of the branch and of the branches it merges, oldest first, with
  its mode, id and counts or its state; each survivor those runs killed or recorded; each survivor first seen
  on those branches and scheduled, with its follow-up; `No mutation run.`, or `No mutation scope declared.`
  for a package without one), the review rounds from
  the findings ledger, the decisions (accepted findings, the lot declaration's `accept` and `revised` entries,
  the rows of `decisions.md`, then, in a lot folder, one row per answer `answers/q<k>.json` in `k` order:
  `q<k> <question text> -> <answer>`, by who answered, on the UTC day of the answer; an answer is never copied
  into `decisions.md`), the logged findings as follow-ups, and who reviewed and posted it (`git config
  user.name`; no name set is refused). Every section is always there, saying so in one line when empty; a
  branch that does not hold the lots on top of the recorded base lists none as committed and says so. Each
  finding is printed with its id, its text without one leading reviewer tag `[...]`. The ledger is read whole:
  every row after its header with the header's cell count is a finding, whatever its id (`R<n>-<k>`, `TR3-1`,
  `F-a`, printed as written), notes between rounds included; its round is the round cell's, else the one an
  `R<n>-` id names, else the row is refused. A state is read as a history (`fix wrong 2 (...) - fixed 3
  (reasoned)`): it starts with `fixed`, `accepted`, `logged`, `open`, `fix to verify`, `fix wrong` or
  `reopened`, and a spaced dash starts a new part only before `fixed <n>`, `reopened <n> by <id>`, `fix wrong
  <n>`, `fix to verify`, a closing `open`, or a later `accepted` or `logged` followed by ` (`, `: ` or a
  spaced dash; any other spaced dash belongs to the text before it. The last part decides (`fix wrong`,
  `reopened` and `fix to verify` leave the finding open), an accepted one's reason being the rest (in its
  parentheses, or after `- ` / `: `); a state recap cannot read is refused with the row's id. A `file:line` is
  printed relative to the repository, or to the workspace folder for a sibling repository (the parent of the
  main checkout; of the `.worktrees` folder when the repository is gone), never absolute: an absolute path
  outside both, or one the rewrite does not reach (a `/` starting a path segment after a backtick, a quote,
  `=`, `[`, `-`; `~/`), is refused with the row's id; a `/` starting no segment (`a.ts / b.ts`, `+/- 2`) and
  URLs stay. Where a finding was logged, the hand-over folder and the lots file's notes are left out. It writes
  nothing.

## Rebuilding a canceled lot

A lot canceled and rebuilt on a fresh branch (its commits brought over by a cherry-pick) would start with an empty tdd
ledger: its production exists already, so every passing case would be refused at `tdd red` as proving nothing.
`lot start <brief.json> --from <lot>` keeps the canceled lot's red receipts instead:

1. Stop the old lot (`dialecte lot stop <lot>`): only a canceled lot is a source. A failed, working, ready or
   input-required one is refused naming `lot stop`; one canceled by its `abandoned.json` marker only is refused until
   the run its marker names ends; a committed or landed one has its work on main already.
2. Start the new lot with `--from <lot>`. The start copies the source's ledger (and its `.dialecte/lot.json` when it
   has one) into the new lot's folder, `carry/ledger.json` and `carry/lot.json`, and the source lot folder's
   retirements of reds (when it has any) into `carry/retirements.jsonl`, with their sha256 in `carry.json`: the
   source's worktree may be pruned afterwards. A red a person retired in the source is not carried. `--dry-run` names what it would carry and writes nothing.
3. Bring the work over (the cherry-pick), then run `dialecte tdd red` before any other production edit: a case's red
   is carried only when its test code is byte-identical to what the source's named green ran, as the source's own
   status counted it, and the lot's whole production surface reads as it did at that green. Any production edit before
   that first `tdd red` refuses every carry; reverted, the next `tdd red` carries again. The source side is the
   production state its own runs recorded; today's side is read with today's `package.json`, so a change of which
   files count as production only refuses, never carries. A carried red is flagged `carried` and names the source lot; a case that cannot be carried is refused
   with the reason, never silently.
4. Run `dialecte tdd green`: greens are never carried, each case runs at today's tree.

## Landing through the host's queue

`dialecte lot land <id>` lands a lot through its change request: the committed HEAD (a push carries only commits: a
worktree holding a change not committed is refused first, the paths named, with the way out: commit them through the
hook, or remove them, then land again), rebased onto `origin/<base>` when
behind it (a conflict undone, its files named, nothing pushed), pushed
with a lease, its change request opened or reused with the title and body `lot describe` renders from the lot's records
through the repository's change-request template (its host's path), on the rebased head before the push: the title is the lot's own message
(the first commit lot of its brief), never the branch's last commit, so a merge of main never becomes the squash title,
and the body is the lot's final state, never its commit bodies. Each lot message is one line of at most 100 characters (one effect; the rest goes in the summary or the step behaviours): `lot start` and `lot brief` refuse a longer one; `lot land` does not, so an open lot is not blocked. Each lot message is public text too: `lot start` and `lot brief` refuse one holding a path, a link, a reference, a forbidden word or a plan entry id. The message is changed with `dialecte lot brief`, so a
re-versioned release lot needs no hand edit of its title. A landing that stops before its change request is recorded (the host refused to open it, or its read after) keeps the branch and the head in `landing.json`: `lot land` says so, and `lot approve`, `lot review` and `lot status` name `lot land`, which finishes it, reusing an open one. A lot that changes package.json's version (read at the lot's
own fork point: a lot started on an open release lot sets none of its own) is refused while its title does not name
the new version, by `lot describe`, `lot land` before anything is pushed and `lot approve` before anything is queued. A
reused change request whose title or body reads otherwise is edited, a person's part after the template's kept marker
kept; records that do not render push nothing.
The change request is always a draft and `lot land` never queues it: CI runs on every push while the lot goes on, and
`lot approve`, a person's step, queues it (below). An approval is for one head: a reused change request queued or ready
whose head to push no person approved (`approvals.jsonl`) is taken back out of the queue before the push (auto-merge
off, then a draft again), so no refusal after the push leaves an unapproved head queued, and every landing checks,
so a landing stopped after its push heals on the next one. A rebase that keeps the tree but moves the sha takes it out
too: the person approves the new head. A change request queued at a head a person approved is left as it is. `--draft`, from when `lot land` queued, is refused (exit 2) naming the change. The queue
runs the full suite on the lot on top of main and the lots ahead of it, then squashes it onto main; nothing reaches
main another way. The landing is recorded in `<lot folder>/landing.json` (its change request and the head it pushed: the next
push's lease, and the head a landed lot's final record takes) and as the lot's hand-over entry (`pending`). A lot
already merged is not pushed again: `lot land` writes its landed fact, commits its entry, names the commits made since
(they land in a new lot) and prints the close line; `lot close` reads the same landing state (a squash read offline
from the tree, or the change request the host says merged), after bringing the local base branch up to origin's. The push's lease is pinned to the head the
last landing pushed, a lot must be on its branch, and a lot cut from another lot is refused until stacks land.
Before anything is written, after the scope hold and before the `tests.json` hold, the lot's commits since its lot base
are read: a trailer (the last trailer block of a message, never its body), an author or a committer naming a
coding-agent host (the signatures of the host table), or a forbidden word or reference anywhere in a message, refuses
(exit 1, nothing pushed, no rebase, no change request) naming the commit, the field and the value (a private list's word masked as (private), in a trailer key too), with the way to
reword it; `dialecte rules` reports the same faults as `commit-identity` errors in the lot's worktree.

Right after those, the lot's commit messages (every line, the subject included) and the `changes/` entries it adds or
edits are held to the model names: every model of the tier map (and the first word of each that holds a space) and every
`vendor` and `model` its stations recorded in `events.jsonl`, whole words with the case ignored. A match refuses (exit 1,
no entry, no rebase, nothing pushed) naming the commit or file, the line and the name; an events file that cannot be
read refuses too. The rendered title and the body's lines above the kept part are held the same way after the rebase and
before the push, with the body line number counted in the body itself (`lot describe --print` shows the title and a blank
line first); `lot describe` and `lot approve` refuse such a title or body before sending it. Reword the commit or the
entry, or change the brief, and run the verb again.

## Reviewer sections and what a render keeps

A lot writes the sections its reviewer needs (a deviation from the design, a removal the fix refuses) in its brief, not
on the host: `"sections": [{ "heading": "Deviations from the design", "text": "..." }]`, each heading one line without
`#`, each text markdown. `dialecte lot brief` adds, rewrites, reorders or removes them, recording who and why. Every
render of the change request (`lot land`, `lot describe`, `lot approve`) shows them verbatim: at the template's
`<!-- dialecte:reviewer-sections -->` marker, else just before the kept part, each under a heading at the level of the
template heading above it. `lot start` and `lot brief` refuse a malformed section, a reference, a plan entry id or a link
in one; a path is checked at render, against the lot's tree, like every record. A section must not open a fence, a
comment or an HTML block (a `<details>` included) it never closes, nor hold a task box: the host would hide what follows,
or a tick there would never stay.

Above the kept heading the body is the records'; below it, the person's. Nothing a person wrote is dropped without a
word: each send appends the hashes of the lines it sent above the kept heading to `<lot folder>/sent-body.jsonl` (per
change request, never rewritten), and a render refuses, sending nothing, a body holding there a line neither recorded
nor in the new render. The refusal names the lines and the ways out: record them in the brief's sections (or the record
they belong to), move them under the kept heading, or remove them from the body. A line the cli wrote earlier (a count
since changed, a section since removed) was recorded and passes. The record is of every line ever sent: a line a person writes that
equals one the cli sent earlier passes as the cli's (a known limit). A task box above the kept heading reads unticked: the
records decide it. Every send reads the change request again just before the host call and renders over that body, so
an edit made while `lot land` pushed is carried or refused, never overwritten; the host has no compare-and-swap, so the
moment between that read and the edit is the one window left.

A refusal that comes after a step that cannot be undone says so. After `lot land`'s push, the head is out and the body
is not updated (or, for a change request it just opened, its lines are not recorded): fix what the line names and run
`lot land` again, which re-renders and sends with nothing new to push. After `lot approve` recorded its approval, the
change request is not queued: fix it and run `lot approve` again, which queues the same head.

A body sent by an older cli has no record: its headings at the template's level and its unclosed blocks are checked
(a paragraph there is not seen), once, since the render that passes records it. A record that does not read refuses
every render, naming the file: remove it, and the next render runs that check and records again.

## Review on the change request page

The change request page is the review tool: its changed-files view holds the file tree, the full files and the line comments.
`dialecte lot review <id>` adds the half that never goes on the host: it prints the lot's state, its change request with the
head it is at, the head the lot landed and the worktree's HEAD, the checks, the brief's goal and steps, the tests
record, `decisions.md`, every finding with its text and state, the standard line, and what `lot approve` would refuse;
then it opens the changed files. It writes nothing.

Points that can be public are line comments on the change request, prefixed `blocking:`, `should-fix:` or `nit:`
(should-fix when none). `dialecte lot review <id> --comments --round <n>` brings them back as findings of round n, each
comment once; the lot fixes them as a review round. Private points (the plans, the standard) never go on the host: they
are recorded with `lot finding`.

`dialecte lot approve <id> --by <who> [--reason <text>]` is the approval: once the change request is at the head the lot
landed, its checks are green there and no finding but a nit is open, it records a person's `approve` verdict
(`approvals.jsonl`, shown in `review.jsonl` and in the body by kind only, for that head: a later commit needs a new
approval), renders the body again and queues the change
request: the only verb that queues. It first asks the host once which queue it offers the change request: a lot queued
alone whose host allows no auto-merge and has no queue on its base branch is refused before anything is recorded or
sent, naming what to turn on; a read the host refuses refuses nothing, and the queue goes ahead as before. A lot started with `--on` whose change request still merges into its parent's
branch queues as a native stack up to it (the host's stack merge), and only once the parent's change request (read by the
parent's branch) is queued, auto-merge on or in the host's queue, so
nothing unapproved joins the queue; without native stacks it waits for the parent to merge (then `lot land` it again,
which moves it onto the base). Either refusal records nothing. The cli's own lots take `--by orchestrator` after the orchestrator's independent review; every other package
waits for a person.

`dialecte lot design <id> --from <DESIGN.md>` records a lot's design before its tests, by the sha256 of its bytes, and
keeps a copy in the lot folder. A person or the orchestrator approves it from the main checkout, never from the lot's
own worktree: `dialecte lot design <id> --approve --by <who>`. The approval holds for that content and for the need it
was given against: an edit of the file reads stale, and a scope that reaches a new shared area reads not approved until
it is approved again. A lot needs a design when its scope lies in a `dialecte.risk.high` area (the repository's shared
concepts) or is broader than one, or when it carries out a plan entry of kind `lot`; `--waive --by <who> --reason
<text>` lets such a lot go on without one, recorded and shown. `lot start`, `lot status`, `lot forecast`, the card and
the change request body say where the design stands.

An approval rests on a saved review of exactly the bytes approved. A reviewer is anyone: a person, an agent, another
session. The review is a markdown file beside the design (any `*.md` file in its folder) or one named with
`--verdict <file>`. It holds two lines:

```text
Design: <the first 12 characters of the hash lot design printed, or more>
Verdict: READY
```

Start the file on line 1 with the lines, with no title above and no blank line between them. These are the opening
lines: they start at column 0, and a list marker or bold is allowed. A `Verdict:` line, or a `Design:` or
`Supersedes:` line with a hash, anywhere else blocks the review, **samples included**. Such a line is one whose first
word is the key, marks and markup apart (indentation, quote, heading, list, table, task box, emphasis, tags, links):
indented, quoted, fenced or inside a comment, it still counts. A mention in the middle of a sentence does not. Write a
sample without its colon (`Verdict READY`).

A `Verdict:` line reads READY when it is `READY` alone or `READY` followed by notes, a stop or a dash. It reads
NOT READY when it starts with `NOT READY`, and anything else is unrecognized. All of a review's `Verdict:` lines must
agree. If two disagree, the review is unrecognized and blocks, so a reviewer who changes their mind writes a new
review file. A fenced sample counts among them, and the refusal does not give the line to write: the new file needs its
`Supersedes:` line too, as below. A fence left open makes the review unrecognized.

Save each review under a new name; never write over one. A later READY review supersedes an older review of the same
hash that does not pass when it names that file by its sha256, on a third line of the opening lines.

```text
Design: <the first 12 characters of the hash lot design printed, or more>
Verdict: READY
Supersedes: <the first 12 characters of the older review's sha256, or more>
```

The value comes from the older file as it is now:

```bash
shasum -a 256 <older review>
```

Use one line per file. Add the line only to a READY that answers an older review of the same hash which does not pass.
It counts only when it fits exactly one of the reviews naming the hash, so two files of the same bytes are never
superseded: remove one copy. A review that does not pass supersedes nothing.

A review refused for its form is superseded like any other review that does not pass, by a `Supersedes:` line in a new
READY file. No old file is edited, moved or renamed. In order of preference: a reviewer saves a new READY review under
a new name, with the three opening lines the refusal prints and one `Supersedes:` line per old file; or the design
gets a new revision, since the old file names the old hash only; or `--waive`. Two old files of the same bytes are
never superseded: remove one copy first.

The approval needs one READY review naming the recorded hash, and no review naming that hash with another verdict, a
superseded one apart.

A READY review of an earlier revision does not carry over. After folding fixes, record the design again and have a
reviewer save a review that names the new hash. `--verdict` adds files to the folder's reviews and never replaces
them; it is how to point at a review once the design's folder is gone. The approval keeps a copy of each review it
rests on in the lot folder. A refusal names what is missing and the lines to save.

`--waive` stays the way around, and it also covers a design recorded on a lot that needs none. While a design is not
approved, `lot design <id>` and `--from` print the verdict line of its folder's reviews.

While a required design is missing, not approved or stale, the lot does not move: `tdd red` in its worktree refuses,
the commit hook's `design` step fails a commit of production code on the lot's branch, `lot land` refuses after its rebase and pushes
nothing, `lot approve` and `lot review` name it, with its route, among their reasons, and `lot status` names that route before any land or approve line, and the hand-over card fails its `design` line. Each reads the shared
areas of the lot base its run resolved, through git, over the scope and every path the change touches. `lot design`
accepts a design file outside any git work tree, where plans live, and refuses one in a scratch or temporary folder,
`/tmp` included.

## A lot's own commits

A lot reads landed only by a commit of its own. `lot start` writes `own-commit-hook.sh` and an empty
`own-commits.log` into the lot folder, then three hooks into the repository's git configuration
(`hook.dialecte-own-post-commit`, `-post-merge` and `-post-rewrite`, each with its `.command` and `.event`). They run
in every worktree of the repository and act only in a lot worktree, through its `.dialecte/lot` link: a commit, an
amend, a cherry-pick, a revert or a true merge made there appends `created <sha>` to the log, and a rebase keeps the
ownership of the commits it replays. A fast-forward, a reset, or a rebase copy of a commit the branch only brought is
never recorded.

The landing state reads a lot's branch against its record: a branch moved forward onto its base with no commit of its
own reads empty (`lot land` then refuses it as holding nothing beyond the base), a lot that landed names its newest
own commit, and the commits past it are its work since the landing. A merge commit of the lot's whose tree is the clean
merge of its two parents (a sync with the base) holds no work of its own; a merge git cannot recompute (a missing
object, more than two parents) counts as no work either, the side that never reads a lot merged. A landed fact that names a commit the lot never
made is stale: every reader takes it as no fact, and `lot land`, `lot close` and `lot prune` move it aside to
`landed.stale.json`. A fact the host proved (`host`) is never stale.

Recording needs git 2.54 or later (hooks in git's configuration). On an older git, or one whose version does not
read, `lot start` starts the lot unrecorded with one note; a configuration that cannot be written does the same, with
git's reason. An unrecorded lot, like a lot started before the record existed, reads landed as before: its tip on the
base, or its work contained in it. The hook entries stay in the configuration after the last lot; `git config
--remove-section hook.dialecte-own-<event>` removes each one.

Contributors: the cli's tests of the real hooks need git 2.54 on the machine that runs them; on an older git their
guard fails naming the floor.

## Commit entries and path moves

The brief's `lots` is the list of the lot's commits, and every path the lot commits sits in its own entry: a path
inside a listed file or folder (`lib/` places `lib/new.ts`), the first such entry when two hold it. The commit hook's
commit-set step refuses, before any other verdict, a commit while a held path of the lot's work sits in no entry, a
whole commit included; it names each such path and the route `lot brief <lot> --from <file> --by <person or
orchestrator> --reason <why>`: move the path into an open entry, append an entry, or remove the path if it is not
meant to be committed; a path the lot's branch committed already goes into the last entry.

`lot brief` takes that move: a new brief whose lots never get shorter, a lot's paths (or message) changed in place, or
lots appended at the end. An equal-length rewrite of entries that own no committed work passes; a move touching
committed work is refused by the rules below, not by the field check. The new brief passes the field checks of a rewrite
(every start check but the scope coverage pair) and the start's public-text checks. A move is signed by a person or the
orchestrator, from the main checkout, each moved path inside the effective scope (a path added with
`lot scope --add` first), and is judged against the paths the lot's worktree committed since its lot base: a committed path keeps the
entry that owns it, a committed path in no entry goes only into the last existing entry, an append waits until every
committed path sits in an entry, and a path not committed never moves into or out of an entry owning committed work.
Each moved path prints one line, entries counted from 1: `moved <path>: entry <i> → entry <j>`, `placed <path>: entry
<j>`, `removed <path> from entry <i> (unplaced: every commit is refused while it differs from the lot base)`, and `appended entry <k>:
<message>` before the lines of the paths it places.

A lot started before this rule, holding a committed path in no entry, places that path into its last entry once
(`lot brief`, signed), then commits as before.

## Wiring sites

A design's plan holds one `## Wiring sites` table that says where the work is wired: every production site (a
function, class, constant or type declared at the first column of a file) already declared at the base that the lot
changes or must rewire, and the step of the brief that binds it. A site the lot adds is not declared at the base and
is refused ("is not declared in `<file>` at the base"): a lot that only adds new files writes one `none` row with `new
files only`; new files beside changed sites take no row. The heading line is written once, above a header of six
columns:

```
| Site | File | Step | Bound | Old export | Note |
|---|---|---|---|---|---|
| `subscribe` | `src/dataflow/subscribe.ts` | 1 | row | - | |
| `subscribeAll` | `src/dataflow/subscribe.ts` | 1 | compile | `subscribe` in `src/dataflow/old.ts` | |
| `other` | `src/other.ts` | out | - | - | wired by another lot |
| none | - | - | - | - | new files only |
```

- Site: one identifier in backticks, or `none`. File: one relative path in backticks (no `..`), `-` on a `none` row.
- Step: the brief's step number from 1, `out` for a site no step of the brief wires, or `feature:number` and
  `feature:out` when several briefs read the plan; `-` on a `none` row.
- Bound: `row` (a behaviour of the step holds the site's name in backticks, alone: one site each) or `compile` (the
  type check binds it through the old export), `-` on `out` and `none` rows. A `compile` row names its Old export as
  `` `name` in `path` ``, a typed file that declares it at the base, linked to the site; any other row has `-`.
- Note: some text on an `out` row; `no production path` or `new files only` on a `none` row, which says the design
  touches no production site (refused when the scope proves otherwise, and when it holds a folder or a glob).

A table with any fault of form binds nothing: the refusal names every fault of the table, each with its line (a `none` row names its first off cell).

`lot start` refuses a design whose table is missing or malformed, names a site its file does not declare at the base
or a site outside the scope, binds a step past the brief's count, or leaves a `row` site unbound or sharing its
behaviour with another site; each line names the plan line and the fix, then `lot start` again. On a step already
holding six behaviours, split the step or mark the site `compile`.

`lot brief` refuses a new brief that makes a wiring fault the stored brief does not have, one line per site, and prints
the faults both share as `!` notes, the brief written. An unbound or shared site is told to add (or keep) a behaviour
holding the site, then `lot brief` again; on a step holding six behaviours it is told to replace a behaviour of the
step with one holding the site alone, or to mark the site `compile` through `lot design <lot> --from <file>`, then
`lot design <lot> --approve --by <who>`.

`lot approve` (and the reasons `lot review` prints) gives every fault of the stored brief against the recorded design,
each with the route that clears it, then `lot approve` again:

- an unbound or shared site: `lot brief <lot> --from <brief.json> --by <who> --reason <text>` with the behaviour (on a
  full step, replace one, or mark the site `compile` through the design route);
- a site outside the scope: `lot scope <lot> --add <file> --by <who> --reason <text>`;
- a table fault, a site not at the base, or an old export not at the base or not linked: the design route with the
  table fixed;
- a `compile` row whose old export is still declared or exported at the landed head: delete or rename it in its file
  (drop any `export *` that re-exports it), commit, `lot land <lot>`.
