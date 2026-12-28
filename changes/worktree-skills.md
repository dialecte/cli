### Added

- `lot start` and `worktree add` sync the skills into the new worktree of a project with a root `package.json`: for each agent host the cli detects and each skills folder that holds a sync manifest in the worktree or the main checkout, with the vendor known and the main checkout's `--contributing` choice, without touching `AGENTS.md`. A skills folder that is a link, or whose synced files the project commits, is left as it is. A note says what was synced, what was left and why; a failed sync never fails the start.

### Changed

- **Breaking:** `lot station start` refuses a worktree whose skills or station agents a sync would change (exit 2, no event), and prints the command that clears it: `cd {worktree} && node {cli} skills sync --agent {agents} --no-agents-file`, with `--contributing` or `--vendor` when needed; where the claude target has no known vendor, the command holds `--vendor <…>` for you to fill in. A folder or file of your own, a linked skills folder and committed skills never refuse; a simulated lot is not checked. When the check cannot judge, the start goes on and says `not checked`.
- **Breaking:** `lot close` and `worktree prune` no longer keep a worktree for what a skills sync wrote in it: a manifest, and the links, copies and station agent files it lists. **An edit to a listed copy or station agent file, and a file you add inside a listed copy, are deleted with the worktree.** Anything no manifest lists still keeps it, and so does everything under a manifest that does not read. A review throwaway is judged the same way.
- **Breaking:** A `skills sync` narrowed by `--agent` to leave claude out no longer removes the station agent files, and no longer writes `--vendor` into the claude manifest. To drop claude for good, delete by hand `.claude/agents/dialecte-*.md`, the synced folders of `.claude/skills` and its `.dialecte-skills.json`.
- `skills sync --vendor` still writes the vendor into the manifests of folders it does not sync, except the claude one, one that HEAD holds, and one reached through a link.
- In a linked worktree, `skills sync` adds what it wrote to the shared exclude file, so `git status` does not list it.
- `doctor` reports a synced skill that is gone from the disk as lacking.
