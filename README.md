# @dialecte/cli

The Dialecte cli runs the lot engine and the lookups for packages of the Dialecte family and for apps built on a
dialecte, by hand or from an agent.

## Install

```bash
npm i -D @dialecte/cli   # provides the `dialecte` binary
```

`typescript` is a peer dependency: `bench` and `audit` use the package's own compiler.

## Documentation

The guide, a page per command and the roadmap are on [the documentation site](https://dialecte.github.io/cli/).

## Commands

`dialecte --help` lists the commands by family, and `dialecte <command> --help` prints that command only.
`dialecte --help --json` answers every command (its name, family, summary, usage, notes, exit codes, example, verbs
and flags) and the renamed forms.

Exit codes: 0 an answer or green, 1 nothing found or a failed check, 2 usage or refused; a command says when it
differs.

## Profiles

One field of package.json, `dialecte.profile`, says what the package is to the cli:

- `consumer`, the default: an app built on a dialecte, where `dialecte contrib` refuses.
- `contributor`: a package of the Dialecte family, where `rules` and the hand-over also refuse plan tags, acceptance
  criteria and ticket numbers unless `dialecte.allowReferences` lifts them, and `dialecte contrib` runs the code
  rules, the changelog check, the package steps (by default the docs build and the type bench) and the release row
  (no dependency named by a local folder).

Any other value is refused: `dialecte.profile: <value> is not a profile; profiles: contributor, consumer`.

More in [the guide's profiles section](https://dialecte.github.io/cli/guide/getting-started#profiles).

## The base branch

Every command that reads the base branch finds it the same way, the first rule that answers winning:

1. `dialecte.baseBranch` when set; a value naming no branch is refused.
2. The branch `origin/HEAD` names.
3. `main`.
4. `master`.
5. Nothing found: refused, naming the fix.

Each rule reads the branch where it is newest, the local branch or origin's, and origin's when they diverged.

More in [the guide's base branch section](https://dialecte.github.io/cli/guide/concepts#the-base-branch).

## MCP server

`@dialecte/mcp`, an MCP server of five read-only lookups (`api`, `schema`, `members`, `doctor` and `models`), is
built and not published yet.

## How it fits the ecosystem

| Package             | Bin               | Audience                                                                                          | Phase    |
| ------------------- | ----------------- | ------------------------------------------------------------------------------------------------- | -------- |
| `@dialecte/create`  | `create-dialecte` | new-dialect authors                                                                               | scaffold |
| **`@dialecte/cli`** | **`dialecte`**    | **packages of the Dialecte family and apps built on a dialecte, by hand, from an agent or in CI** | **dev**  |
| `@dialecte/core`    | `dialecte-xmlfmt` | libraries                                                                                         | runtime  |
| `@dialecte/scl`     | none              | libraries                                                                                         | runtime  |
