# Working with agents

The cli is the contract between a package and any agent harness: an agent runs the same commands a person does, and
reads the same answers.

## At the start of a session

With the contributor skills, `skills sync` writes a section in the project's `AGENTS.md` that tells the agent to run
`doctor --brief` at the start of a session. `doctor --brief` prints nothing when all is in sync, and one line per problem otherwise
([doctor](../commands/doctor.md)).

## Skills

Every Dialecte package ships the agent skills that describe it, versioned with its code. `skills sync` installs the
consumer skills of the package's dependencies where the agents read skills: each harness reads its own folder, and
several read the shared `.agents/skills` folder. `--contributing` adds the contributor skills, the ones for changing
a package of the Dialecte family. The cli ships two skills itself, `dialecte-lot` (a consumer skill) and `dialecte-contributing` (a contributor
skill), so `skills sync` installs them from the cli with no other package involved. `skills check` fails on a skill that cites an API, a path, a script or a cli
invocation that does not exist. The [skills page](../commands/skills.md) names the folders and the options.

## What an agent reads first

Before writing code, an agent looks up what already exists: [`api`](../commands/api.md) finds a method by what it
needs and shows its contract, [`explain`](../commands/explain.md) says what an error or diagnostic code means,
[`schema`](../commands/schema.md) says what an element may hold and where, and
[`members`](../commands/members.md) lists the members of an expression of the live types.

The lookups take `--json`, and so do the verbs an agent reads an answer from; each command page lists its flags.
Every command shares one line of exit codes:

> Exit codes: 0 an answer or green, 1 nothing found or a failed check, 2 usage or refused; a command says when it
> differs.

The published site also serves the whole documentation for agents in two files at its root:
[llms.txt](https://dialecte.github.io/cli/llms.txt), an index of the pages, and
[llms-full.txt](https://dialecte.github.io/cli/llms-full.txt), every page in one file.

## MCP

An MCP server of the lookups `api`, `schema`, `members`, `doctor` and `models`, `@dialecte/mcp`, is built and not
published yet.

## Lot stations

In a lot, each station is a role an agent plays: the test station writes the tests, the implementer changes
production code, the reviewer changes nothing. `lot station` records each station's start and end in the lot's
events, and `lot report` reads them back ([lot](../commands/lot.md)).

The role rule, that each station changes only what its role may change, is taught by the skills. The cli holds it
only where it can: tests are frozen after their red, and the commit hook's scope step holds the lot's paths. Stations
name a tier, one of fast, standard, strong and frontier, and [`dialecte models`](../commands/models.md) says which
model that tier means for the project's vendor.
