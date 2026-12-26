### Added

- A personal key `models` says which model serves each tier (vendor, tier, `{ model, effort? }`), in `config.yml`, its `repos:` entry or `.dialecterc.local`. `runner run` reads it from the settings of the lot's worktree at each run, so a change applies from the next station; a policy bound on it still holds. The agent is given the model family only (the first word of the name). Only the `anthropic` rows are read today; the others are accepted and not read. Refused settings start nothing (`settings-refused`, exit 2).
