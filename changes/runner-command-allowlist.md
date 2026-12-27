### Added

- A station run on the agent by `dialecte runner run` runs some plain shell commands without asking: `pwd` and `ls [<path>]` for every station, and `git status`, `git diff`, `git log` and `git show` for a station that judges. Every other command still waits for a person's answer, and the held line says why. No listed command runs the lot's code or the cli.
- A write to `.git`, `node_modules`, `.npmrc` or the hooks folder of the worktree, by any path that leads there, is held for a person. A run is refused when the hooks folder cannot be resolved.
- The words stations never run (`git commit`, `git push`, `rm` and the others) are denied at the session.
- The station prompt names the commands that run without asking; in the print form it says that shell commands are denied.
