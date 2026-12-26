# dialecte orchestrate

<!-- dialecte-reference: generated from the command map by npm run doc:generate; edit the map, not this block -->

The read-only orchestrator state of a workspace

```text
orchestrate - The read-only orchestrator state of a workspace

  dialecte orchestrate status [--workspace <path>] [--json]
  dialecte orchestrate person-lines --queue <file> [--json]
  dialecte orchestrate gather [--repository <path>] [--json]

  status - reads state.json and log.jsonl below the state home for the selected workspace and prints
           the render of state.json; a missing, stale or unreadable STATE.md and skipped log lines
           are notes; nothing is written
  --workspace - selects a workspace path (relative to the current folder); the current folder is
                selected by default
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
                 still listed
  --queue - the queue file (relative to the current folder); required, there is no default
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

exit codes:
  1  status: orchestrator state is missing or damaged (state.json, or a damaged or unreadable log)
  0  person-lines: the queue file was read with no damage (a line the verb would refuse is a listing, not a failure)
  1  person-lines: the queue file is missing or unreadable, its shape line is missing or unknown, or a line is damaged (everything readable is still listed)
  1  gather: the host refused a read (nothing partial is printed)
  2  no verb or an unknown one, unknown arguments or options, --queue missing, the selected workspace is not a directory, --repository is not a directory, or the state home is inside it or cannot be read
e.g. dialecte orchestrate status --workspace . --json
```

Verbs: `status`, `person-lines`, `gather`

Flags: `--workspace`, `--json`, `--queue`, `--repository`
<!-- /dialecte-reference -->

`dialecte orchestrate status` reads the orchestrator state for the current working directory. Use
`--workspace <path>` to select another directory; relative paths start at the current working directory. The
workspace is identified by its real path, so a symlink selects the same state.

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

The command is read-only: it creates no folder, repairs no file and appends no event. It always renders from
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
