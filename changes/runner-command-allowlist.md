### Added

- A station run on the agent by `dialecte runner run` runs some plain shell commands without asking: `pwd` and `ls [<path>]` for every station, and `git status`, `git diff`, `git log` and `git show` for a station that judges. Every other command still waits for a person's answer or is refused, and the held line says why. No listed command runs the lot's code or the cli.
- The agent is told to ask for every shell command the model calls, those it would run by itself included. Reads and searches inside the worktree, and loading a skill, are not asked for.
- A read-only command that is not listed (`cat`, `grep`, a pipe) now waits too; a run nobody watches ends as stalled on it.
- A write on the agent to `.git`, `node_modules`, `.npmrc` or the hooks folder of the worktree, by any path that leads there, is held for a person. A run is refused when the hooks folder cannot be resolved.
- The words stations never run (`git commit`, `git push`, `rm` and the others) are denied at the session.
- The station prompt names the commands that run without asking; in the print form it says that shell commands are denied.
