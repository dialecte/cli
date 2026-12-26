# dialecte models

<!-- dialecte-reference: generated from the command map by npm run doc:generate; edit the map, not this block -->

Which model each tier (fast, standard, strong, frontier) means for the project's vendor

```text
models - Which model each tier (fast, standard, strong, frontier) means for the project's vendor

  dialecte models [--vendor <anthropic|openai|google|microsoft>] [--json]

  the table is the release's: the personal key models (vendor, tier, { model, effort? }) replaces a
    tier for runner run, read at each run from the settings of the lot's worktree
  the agent is given the model family only (the first word), so a version written in the key changes
    nothing, and a policy oneOf written with versions bounds the text, not the version served
  a pinned profile reads the rows of models.anthropic only: those of the other vendors are accepted
    and not read

exit codes:
  1  an unknown vendor
  2  no vendor known
e.g. dialecte models --vendor openai
```

Flags: `--vendor`, `--json`
<!-- /dialecte-reference -->

- `dialecte models [--vendor <id>] [--json]`: the model each tier means for the vendor the project uses
  (`anthropic`, `openai`, `google`, `microsoft`), one line per tier, the date the rows were checked and what each tier
  is for. Agents name a tier (`standard`) and ask this command which model that is. The vendor is the one
  `dialecte skills sync` remembered as `vendor` in `.dialecte-skills.json`, in every skill folder of the
  project. Sync detects it from the project (`.claude/`, `AGENTS.md` + `.codex/`, `.gemini/`; a folder holding
  only the skills a sync wrote is no evidence) and asks on a terminal when several agents, a multi-vendor host
  (`.github/copilot-instructions.md` or `.github/skills`, `.cursor`) or none are found: among the families the detected
  agents serve, in the tier map's order (the host found by `.github/copilot-instructions.md` or `.github/skills`:
  `anthropic`, `openai`, `google`, `microsoft`; the one found by `.cursor`: the first three), or every family when none
  is found. The `microsoft` family is served by the first of those two hosts only; its tiers are model ids that host
  takes as written (`mai-code-2-flash` for fast and standard, `mai-code-2` for strong and frontier). Without a terminal,
  a sync that cannot tell installs the skills without a vendor (`models` stays unset: the skills need none) and says how
  to set it: `--vendor <id>`, which also sets it without asking. When manifests disagree, `models` warns on stderr,
  naming them, and uses the most recently written; an unknown vendor id in a manifest is ignored with a warning. Exit
  1 for an unknown `--vendor`, 2 when no vendor is known.
