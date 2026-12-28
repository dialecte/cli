### Changed

- **Breaking:** `dialecte skills sync` writes no Claude Code `SessionStart` hook any more and never edits `.claude/settings.json`: a settings file is your own. The session-start check stays as the section of `AGENTS.md`, for every agent; `--no-agents-file` leaves it out.
- **Breaking:** `--no-session-check` is gone, and `skills sync` refuses an option it does not know instead of ignoring it: `skills: unknown option {option}`, followed by the usage of `skills` (exit 2). `--agent`, `--from` and `--vendor` without a value are refused the same way (exit 2) instead of taking the default: `skills: {option} needs a value`.
- A `.claude/settings.json` now counts as your own file: as production for `tdd`, and as evidence of the vendor.
- **Breaking:** a cli started from the npx cache, or from the `node_modules` of a folder above the repository, no longer runs in a project that depends on `@dialecte/cli`: it says `npm install`, then `npx --no-install dialecte …`, and exits 2 (`doctor --brief` prints the line and exits 0). The main checkout's install still serves its linked worktrees; a member of a workspace is served by the workspace's install; help and an unknown command answer as before. A linked worktree of a workspace member has to run its own `npm install`.
- The default test steps of `gate` run `npx --no-install vitest run`, so they never download a package; a package that lists its own `tests` step keeps its text.
- The commands the cli prints (`doctor`'s fix, the station agent files' note, `api`, `new verb`) read `npx --no-install dialecte …`.

A hook an earlier sync wrote stays. The current one (`./node_modules/.bin/dialecte doctor --brief`) still works. Older ones run npx and no sync replaces them: open `.claude/settings.json` and delete the `SessionStart` hook by hand if it runs `npx --no-install @dialecte/cli doctor --brief` or `npx @dialecte/cli doctor --brief` (the second can download a package).
