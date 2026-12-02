# Roadmap

This page is written by hand and refreshed at each release. It says where the cli is going, not when.

## Goals

- A deterministic cli: every rule a lot follows is a cli refusal, so the result does not depend on which agent
  drives the lot.
- A lower cost per landed change: smaller contexts and cheaper runs, wherever the engine already guarantees the
  result.

## Themes

### Engine-enforced lots

- Landed: tdd receipts, the design gate with reviewed verdicts, the scope held at every commit and at landing, a
  change request landed as a draft and queued only by an approval, and landing and approval refused while a test
  fails on record.
- Next: evidence behind accepted and revised cases, each writing verb run only from its own place, a review gate that
  landing and approval read, and receipts that follow unchanged code across a moved test.

### Stateless orchestration and cheaper runs

- Landed: the lot report of stations, tokens, money and time, and the orchestrator's state kept as records.
- Next: renewing a lot session at a step boundary within a context budget, agent runs behind one seam, and an
  orchestrator that is a script with judgement runs only where judgement is needed.

### Quality checks

- Landed: the code rules and the base-aware rules of `rules`, mutation testing of a declared scope, and the type
  bench measured against the base a change goes onto.
- Next: a rule on long production files, then the longest files split with their behaviour unchanged.

### Working together across machines

- Landed: the conflict forecast of a lot against main and against every other open lot.
- Next: the queue of lots kept in the repository with cli verbs, and intake as cli data.

### Any agent harness

- Landed: skills synced into each harness's folder, model tiers per vendor, and an MCP server of the lookups, built
  and not published yet.
- Next: a harness layer: the cli verbs as MCP tools, and station agents in each harness's format.

### Documentation

- Landed: the guide pages and the documentation site, deployed from main on every docs change.
- Next: nothing planned.

## Releases

One line per release; [the changelog](https://github.com/dialecte/cli/blob/main/CHANGELOG.md) has every change.

- 0.13.0: a design is approved only with a saved READY review of exactly its content, and `lot`, `tdd` and
  `handover` print every refusal on standard error.
- 0.12.0: `lot approve` names the queue the host merges through, and `lot describe` renders a lot's change request.
- 0.11.0: every commit of a lot's branch, its landing and its hand-over are held to the lot's scope, and a cli older
  than a repository asks for runs no lot verb.
- 0.10.0: lots kept on purpose, `lot close --feature`, and the type bench measured against the base a change goes
  onto.
- 0.9.0: `doctor --host` checks every read of the repository's host, and `lot prune` removes what a finished lot
  leaves behind.
- 0.8.3: `lot land` opens a draft and never queues, `lot approve` queues, and `rules` warns with its base-aware
  rules.
- 0.8.2: `ci sync` writes the CI file set from a template, and `lot design` records a lot's design.
- 0.8.1: `lot forecast` forecasts a lot's conflicts, and every temporary folder lives under one scratch root.
- 0.8.0: every record key reads its lock from the tree it checks, and `handover run` refuses a folder that is no lot.
