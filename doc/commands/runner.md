# dialecte runner

<!-- dialecte-reference: generated from the command map by npm run doc:generate; edit the map, not this block -->

Run the station a lot names next as one session of the pinned agent

```text
runner - Run the station a lot names next as one session of the pinned agent

  dialecte runner run <lot> [--json]
  dialecte runner run <lot> --fallback print [--json]
  dialecte runner list [--json]
  dialecte runner attach <session> [--json]
  dialecte runner send <session> <text> [--json]
  dialecte runner cancel <session> [--json]
  dialecte runner answer <session> <request> allow|reject [--json]
  dialecte runner stop <session> [--json]
  dialecte runner judge <kind> <file> [--json]

  run - runs the station the lot's walk names next as one fresh session of the pinned agent: the
        station's start and its one paired end are written through the station verb, each attested
        with the run's session and agent row (a --fallback print run's are not); a refusal before
        the start records nothing
  run --fallback print - when the agent is missing or refuses at start, runs a non-judging station
    in the agent's print form: shell commands denied, files read in the worktree and the lot folder
    only, written in the worktree only, an agent too old to keep to that refused, no relay, start
    and end recorded without the attestation; a run that changed a hook, .npmrc or a git setting
    ends failed and names it
  run - on the agent, one plain listed command runs without asking: every station pwd and ls
        [<path>], a station that judges also git status, diff, log and show; any other command waits
        for a person or is refused, and no listed command runs the code of the lot or the cli
  run - on the agent, a tool call that ran without permission ends the station as failed: one that
        was refused, or one never asked for other than a read, a search, a thought or a skill load;
        a shell command that exited with a failing code counts as run; the turn is cancelled, and
        what the call did is not undone
  a --fallback print run's tokens show as a lower bound in lot report: its start names the command
    executor and its end carries no runner record
  list - the sessions that run now, each with its lot and station
  attach - the history of a live session then its events as they come, until its end; an interrupt
           detaches and sends nothing
  a reader that falls 1 MiB of live events behind is dropped: attach again to replay
  a reader whose connection takes nothing for 5 s is dropped the same way
  send, cancel, answer, stop - one frame to a live session: queue a prompt, cancel the turn, answer
    a held permission, end the station as stopped
  answer - of the requests the agent sends, those the station's rule does not answer are held for a
           person; reads and searches inside the worktree, and loading a skill, are not asked for;
           15 minutes with no event, a held request included, ends the station as stalled
  judge - one fresh read-only session checks what a file says about the code, claim by claim, and
          prints what does not hold and the tokens used; a tool call that ran without permission, as
          for run, ends it with no answer; it reviews nothing and saves no answer; the run's counts
          are kept in the repository's refs/atelier-local/runs/<month>, which the cli never pushes;
          like run, it is refused from a cli too old, stale, or started from a linked worktree of
          the repository it is about
  --json - one object per call, attach one frame per line, each described by runner.schema.json
           (schema 1)

exit codes:
  0  run: the station ended with exit 0; judge: an answer was given, also when claims differ; the other verbs: done
  1  run: the station ended with a failure outcome (its end recorded with verdict failed or limit), or an end the lot refused; answer: no such pending permission; judge: no answer was given
  2  usage; refused before anything was recorded; a session that is not live
e.g. dialecte runner run 0712
```

Verbs: `run`, `list`, `attach`, `send`, `cancel`, `answer`, `stop`, `judge`

Flags: `--json`, `--fallback`
<!-- /dialecte-reference -->
