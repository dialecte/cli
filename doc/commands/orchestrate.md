# dialecte orchestrate

<!-- dialecte-reference: generated from the command map by npm run doc:generate; edit the map, not this block -->

The orchestrator state of a workspace

```text
orchestrate - The orchestrator state of a workspace

  dialecte orchestrate status [--workspace <path>] [--json]
  dialecte orchestrate person-lines --queue <file> [--json]
  dialecte orchestrate gather [--repository <path>] [--json]
  dialecte orchestrate turn-input --role <word> --rules <file> --arrived <file> [--notes <file>]... [--queue <file>] [--repository <path>]
  dialecte orchestrate init [--workspace <path>] [--repo <path>]... [--json]
  dialecte orchestrate lane <name> --repo <path>... [--workspace <path>] [--json]
  dialecte orchestrate takeover --session <id> [--lane <name>] [--workspace <path>] [--json]
  dialecte orchestrate current [--lane <name>] [--workspace <path>] [--json]

  status - reads state.json and log.jsonl below the state home for the selected workspace and prints
           the render of state.json; a missing, stale or unreadable STATE.md and skipped log lines
           are notes; nothing is written
  --workspace - selects a workspace path (relative to the current folder); by default it is
                inferred, the same from a repository, its subfolders and its worktrees: the folder
                above the repository holding _commit-plan/ or .worktrees/, else the parent of the
                repository; in no repository, such a folder at or above the current one, else the
                current one when it holds repositories; never the home folder or above it; else the
                current folder, which init refuses
  --json - the versioned whole status document { schema, workspace, outcome, state, statusLine,
           damage, notes }, each damage and note with its code; described by
           orchestrate-status.schema.json (schema 1)
  the state home is $XDG_STATE_HOME when it is absolute, else ~/.local/state; it must be outside the
    workspace
  person-lines - reads the person queue file and lists what still waits on the person, per driver:
                 each open line with its command and whether its verb would take it now (ready,
                 would refuse with the reasons, or not checked for a verb that is not judged), each
                 open question as it is; only approve lines are judged, by the verb's own readers,
                 and nothing is run or written; a damaged line is listed as damage, the rest is
                 still listed; a line is judged only in the form cd <absolute path> && <this cli>
                 ..., with <this cli> being npx --no-install dialecte in a folder that installs
                 @dialecte/cli, node with the file of the cli that judges, or dialecte, which is
                 trusted by its name; every other form is refused with its reason
  --queue - the queue file (relative to the current folder); there is no default: person-lines
            requires it, turn-input may leave it out
  person-lines --json - the versioned document { schema, queue, outcome, open, closed, drivers,
    damaged }, each entry with its readiness (null for a question); described by
    orchestrate-person-lines.schema.json (schema 1)
  gather - reads the open change requests of one repository through its host, oldest first, one line
           each: number, title, head, draft, queued and its checks (the failing ones named, else the
           pending ones); nothing is written
  --repository - the folder of the repository to read (relative to the current folder); the current
                 folder by default
  gather --json - the versioned document { schema, repository, changeRequests }, each with its
    checks and queue state; a moment's view, not a snapshot; described by
    orchestrate-gather.schema.json (schema 1)
  turn-input - prints one document for one turn of a role: the role, the time, the repository and
               its head, the open change requests, the ten newest commits of the base branch as last
               fetched, the open lots, what waits for the person, the load and free disk, then the
               handed texts, each whole between marks that hold its hash; a damaged queue line exits
               0 with a count (person-lines exits 1); it takes --queue and --repository, no --json,
               and writes nothing
  --role - the word the document names the role with; required
  --rules, --arrived, --notes - the files handed over word for word (relative to the current
    folder): what arrived, then the rules, then the notes in the order given; --rules and --arrived
    are required, --notes is repeatable
  init - writes the missing state of the workspace, one running lane per repository named by its
         path from the workspace (`.` the workspace itself): its direct child checkouts, and itself
         when it is one; a state already there or damaged is never overwritten; a workspace that
         cannot be inferred is named with --workspace
  --repo - a repository the lanes are written for, instead of the checkouts found (relative to the
           current folder, repeatable); a subfolder or a worktree names its repository, which must
           be at or inside the workspace
  init --json - the versioned document { schema, workspace, written, lanes }, each lane with its
    repos and the session holding it or null; described by orchestrate-lanes.schema.json (schema 1)
  lane - makes the named lane hold exactly the --repo repositories (checked as init's), adding the
         lane when the name is new and keeping every other field and its sessions; a re-run changes
         nothing; lanes may share a repository
  takeover - records the session on one lane, the one --lane names, else the only one holding the
             repository of the current folder (in no repository, the only lane of the state); the
             last session of a lane holds it, and one already holding it is not recorded again
  current - prints the lanes of the caller and who holds each: the one --lane names, else those
            holding the repository of the current folder, else in no repository every lane; it
            writes nothing and takes no lock
  --session - the id takeover records, as the caller says it; nothing is read from the environment
  --lane - the lane meant, by name; the normal form when several lanes hold one repository
  lane, takeover and current need a state that init wrote; they answer the init --json document,
    with the one lane for lane and takeover

exit codes:
  1  status: orchestrator state is missing or damaged (state.json, or a damaged or unreadable log)
  0  person-lines: the queue file was read with no damage (a line the verb would refuse is a listing, not a failure)
  1  person-lines: the queue file is missing or unreadable, its shape line is missing or unknown, or a line is damaged (everything readable is still listed)
  1  gather: the host refused a read (nothing partial is printed)
  1  turn-input: the host or git refused a read (nothing partial is printed)
  1  init: a state is already there or damaged, another process is writing it, or the write failed
  1  lane, takeover, current: no state or a damaged one; lane and takeover: another process is writing it, or the write failed
  2  no verb or an unknown one, unknown arguments or options, an empty value or one starting with -- for a verb that reads the state or for turn-input, --queue missing for person-lines, the selected workspace is not a directory, --repository is not a directory, or the state home is inside it or cannot be read
  2  turn-input: --role, --rules or --arrived is missing, a handed file cannot be read, is empty or is not a text file, the queue file is missing or of another shape, or --repository is not a directory
  2  init: no workspace can be inferred, a --repo is in no repository checkout of the workspace, or the workspace holds none or cannot be read
  2  lane, takeover, current: a missing name, --repo or --session, an unknown --lane, a --repo in no repository checkout of the workspace, no lane holding the repository, or for takeover several candidate lanes
e.g. dialecte orchestrate status --workspace . --json
```

Verbs: `status`, `person-lines`, `gather`, `turn-input`, `init`, `lane`, `takeover`, `current`

Flags: `--workspace`, `--json`, `--queue`, `--repository`, `--role`, `--rules`, `--arrived`, `--notes`, `--repo`, `--session`, `--lane`
<!-- /dialecte-reference -->

`dialecte orchestrate status` reads the orchestrator state of a workspace. Use `--workspace <path>` to name it;
relative paths start at the current working directory. The workspace is identified by its real path, so a symlink
selects the same state.

Without `--workspace` it is inferred, so a repository, its subfolders and its worktrees find the same state:

- in a repository: the nearest folder above its main checkout that holds `_commit-plan/` or `.worktrees/`, else the
  parent of the main checkout. A marker inside the repository or one of its worktrees is not read;
- in no repository: the nearest such folder at or above the current one, else the current folder when it holds
  repositories;
- an answer that would be the home folder or above it, and a folder that tells nothing, leave the current folder.

A submodule counts as a plain folder. A workspace that is itself a repository is not inferred from inside: name it
with `--workspace`.

## Lanes and their sessions

`dialecte orchestrate init` writes the state a workspace does not have yet: one running lane per repository, named by
the repository's path from the workspace (`.` for a workspace that is itself a repository). The repositories are the
workspace's direct child checkouts and itself when it is one; a linked worktree is none. `--repo <path>`, repeatable,
names them instead, for one deeper than one level: a subfolder or a worktree names its repository, which must be at or
inside the workspace.

`init` needs a workspace: when none can be inferred it asks for `--workspace` and never takes the current folder. It
never overwrites a state, there or damaged. Writers take `state.lock` in the state folder; one still held after ten
seconds refuses the write, naming its process.

`dialecte orchestrate lane <name> --repo <path>...` makes a lane hold exactly those repositories, adding the lane when
the name is new: a wrong list is corrected by naming the right one, and lanes may share a repository. No verb removes
a lane, so after `lane E --repo cli` the lane `cli` that `init` made stays listed with no session, and `--lane` is the
normal form from `cli`.

`dialecte orchestrate takeover --session <id>` records the session holding a lane, and `dialecte orchestrate current`
prints who holds it. The lane is the one `--lane` names, else the one holding the repository of the current folder (a
worktree counts as its repository); in no repository, every lane is meant. `takeover` needs exactly one, `current`
prints them all. From a repository no lane holds, one outside the workspace included, both refuse. A lane keeps its
sessions in order and the last one holds it; a takeover by the session already holding it changes nothing.

All four answer the workspace, then one line per lane: every lane for `init`, the one for `lane` and `takeover`, the
candidates for `current`. `--json` prints `{ schema, workspace, written, lanes }`, described by
`orchestrate-lanes.schema.json`; `written` says whether the state changed.

## The state home

The state lives in `<state home>/dialecte/orchestrator/<workspace key>/`: `state.json` (the source),
`STATE.md` (a render of it) and `log.jsonl` (one event per line). The state home is `$XDG_STATE_HOME` when it
is an absolute path, else `~/.local/state`: an empty or relative `XDG_STATE_HOME` is ignored, as the XDG
base-directory rule asks, by every reader of the state home alike (the lot-store list, the heavy markers, the
plan marks, the asks folder and the orchestrator). The state home must be outside the selected workspace; one
inside it is refused (exit 2) naming the state home and where it came from, for example
`state home /work/app/.state (from XDG_STATE_HOME) must be outside the workspace /work/app`. A state home whose
path cannot be read (a parent that is a file, a folder without permission) is refused the same way, with the
error code: `state home <path> (from XDG_STATE_HOME) cannot be read: ENOTDIR`.

## What it prints

`status` is read-only: it creates no folder, repairs no file and appends no event. It always renders from
`state.json`; `STATE.md` is only a view of it, so a missing, stale or unreadable `STATE.md` is a note, never
damage, and the next write repairs it.

In text mode, a parsed state prints its render, then one `damage: <message>` line per damage row, then one
`note: <message>` line per note. Without a parsed state it prints the status line when there is no `state.json`,
else the damage lines (an invalid or unreadable state, or a state of another workspace).

Without a parsed state, the JSON `statusLine` follows the damage code: `no orchestrator state for <key>`
(`state-missing`), `invalid orchestrator state for <key>` (`state-invalid`), `unreadable orchestrator state for
<key>` (`state-unreadable`) or `orchestrator state of another workspace for <key>` (`workspace-mismatch`). With a
parsed state it is the first line of the render.

`--json` prints one versioned document, `{ schema, workspace, outcome, state, statusLine, damage, notes }`,
described by `orchestrate-status.schema.json`: one branch per outcome. Its `state` follows
`orchestrator-state.schema.json` and a log line follows `orchestrator-event.schema.json`. All three ship in
`dist/schemas`, published as `@dialecte/cli/schemas/<name>.schema.json`, with their generated types under
`@dialecte/cli/schemas/<name>.schema` (for example `import type { OrchestrateStatus } from
'@dialecte/cli/schemas/orchestrate-status.schema'`). Each damage row and note is
`{ source, code, message }`; the outcome is decided on the codes alone:

| Outcome   | Exit | When                                 |
| --------- | ---- | ------------------------------------ |
| `present` | 0    | a valid state, with or without notes |
| `missing` | 1    | the only damage is `state-missing`   |
| `damaged` | 1    | any other damage                     |

Damage codes: `state-missing`, `state-invalid` (the first broken field, in schema order), `state-unreadable`,
`workspace-mismatch` (a state of another workspace), `log-damaged`, `log-unreadable`.

Note codes: `render-missing`, `render-stale`, `render-unreadable`, `log-skipped`. `notes` is empty when no
state was read.

## The log

A last line without its newline (an append in flight, or one that crashed) is one damaged record while it is
the tail. The next append seals it with a newline; a complete line that is not JSON, or an empty line, is then
skipped and counted in a `log-skipped` note (`log.jsonl: <n> unreadable line(s) skipped`). A complete JSON line
that is not a valid event is a damaged record. The same event written twice is kept twice.

Usage errors, a workspace that is not a directory and a state home inside the workspace or that cannot be
read exit 2.

## A repository's open change requests

`dialecte orchestrate gather` reads the open change requests of one repository, the current folder or
`--repository <path>`, through the repository's host. It needs no state home and writes nothing. Each one is a
line, oldest first:

```text
#<n> <title> · e76baf2 · draft · checks green
#<n> <title> · 1a2b3c4 · checks failing: Check (node 24), Test shard 2
#<n> <title> · 9f8e7d6 · queued · checks pending: Test shard 1
```

`--json` prints one document described by `orchestrate-gather.schema.json`. A refused host read prints its
refusal and exits 1, with nothing partial; so does a repository with more than 100 open change requests. A
`--repository` that is not a directory exits 2.

## One document for one turn of a role

`dialecte orchestrate turn-input --role <word> --rules <file> --arrived <file>` prints everything a turn needs as one
text, and writes nothing. `--notes <file>` may be given several times, `--queue <file>` adds what waits for the person
and `--repository <path>` reads another folder than the current one.

The document has these parts, in this order: the turn (role, time, repository, head), the open change requests, the
ten newest commits of the base branch as last fetched (nothing is fetched), the open lots of the repository's store,
what waits for the person, the machine's load and free disk, then the handed texts: what arrived, the rules and the
notes. Each text is given word for word between two marks that hold the sha256 of its file, so a line inside a text
cannot pass for a fact or for another mark. Titles, subjects and queue texts written by others are quoted on one line.

The answer is whole or it is a refusal: a handed file that cannot be read, is empty or is not a text file and a queue
file that is missing or of another shape exit 2; a refusal of git or of the host exits 1. A queue line that cannot be
read, or a lot whose records cannot be read, is said in the document.
