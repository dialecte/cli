# Getting started

## Install

Install the cli as a development dependency of the package: `npm i -D @dialecte/cli` provides the `dialecte`
binary. `typescript` is a peer dependency, so `bench` and `audit` use the package's own compiler.

## The help and exit codes

`dialecte --help` lists the commands by family, and `dialecte <command> --help` prints that command only.
`dialecte --help --json` answers every command, its verbs, flags and exit codes as data. Each command also has its
page, listed on [the command index](../commands/index.md).

Every command shares one line of exit codes:

> Exit codes: 0 an answer or green, 1 nothing found or a failed check, 2 usage or refused; a command says when it
> differs.

## Zero-config

The commands that measure a dialecte's types (`coverage`, `bench`, `narrowing` and `audit`) need no configuration.
The namespace is the capitalized package name, and the versions are read from the folders under `src/`.
`@dialecte/core` is measured through a built-in test dialecte. A package with another layout overrides these in the
`dialecte` field of its package.json or with the flags the global help lists.

## Profiles

One field of package.json, `dialecte.profile`, says what the package is to the cli. It is read from the
package.json at the command's root, never from a flag or the environment: it describes the package, not the
session.

- `consumer`, the default: an app built on a dialecte. It runs the same lot engine: the gate, the tdd receipts,
  the review ledger and the hand-over. `rules` and the hand-over refuse a standard citation and the package's own
  `referencePatterns`; plan tags, acceptance criteria and ticket numbers are allowed. `dialecte contrib` refuses.
- `contributor`: a package of the Dialecte family. `rules` and the hand-over also refuse plan tags, acceptance
  criteria and ticket numbers, unless `dialecte.allowReferences` lifts them. `dialecte contrib` runs the code
  rules, the changelog check, the package steps (by default the docs build and the type bench) and the release row
  (no dependency named by a local folder). `skills sync` installs the contributor skills too.

Any other value is refused by every command that reads it. `dialecte doctor` prints the profile and warns on a
setting the profile does not need.

A contributor never names the tools that consume it, and keeps the words it never commits on the machine, never in
the repository. `rules`, `dialecte contrib` and the hand-over refuse both lists as whole words; with no list, the
check is not run and `rules` says so. The [rules page](../commands/rules.md) names where each list is read.

The package steps of `dialecte contrib` come from `dialecte.contrib.steps`, which replaces the defaults; an empty
list keeps the built-in rows only. The [contrib page](../commands/contrib.md) has the rows in full.

The hand-over follows the profile: a contributor's card holds a contrib section, the rows of the `dialecte contrib`
record of the tree it commits, and `handover run` refuses without a green contrib record of that tree. A consumer's
card has no contrib section. The [handover page](../commands/handover.md) has both cards.

## What the cli prints

Every line the cli prints is escaped once, so a value from a record, a brief, an argument or an agent can never
forge a line or act on the terminal. The control characters and the bidirectional marks print as `\u{<hex>}`,
such as `\u{a}` for a line feed. `--json` is never escaped: JSON encodes its control characters itself. The lines
the cli relays from its own child processes keep their colours, and every other control in them is escaped.

## Lookups

Each lookup takes `--json`: [`api`](../commands/api.md),
[`members`](../commands/members.md), [`schema`](../commands/schema.md), [`explain`](../commands/explain.md),
[`doctor`](../commands/doctor.md) and [`models`](../commands/models.md).

## Contributing to a Dialecte package

These commands serve whoever changes a Dialecte package, a person or an agent, each with its page: [`rules`](../commands/rules.md), [`gate`](../commands/gate.md),
[`contrib`](../commands/contrib.md), [`tdd`](../commands/tdd.md), [`new`](../commands/new.md),
[`handover`](../commands/handover.md), [`worktree`](../commands/worktree.md), [`lot`](../commands/lot.md),
[`inbox`](../commands/inbox.md), [`health`](../commands/health.md), [`plan`](../commands/plan.md),
[`mutants`](../commands/mutants.md), [`changelog`](../commands/changelog.md), [`ci`](../commands/ci.md) and
[`text`](../commands/text.md).

[The lot engine](lot-engine.md) explains how they fit together in a lot, and [by hand](by-hand.md) how they work
outside one.
