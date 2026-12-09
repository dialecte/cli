### Changed

- In a lot's worktree, `gate --hook` runs the hook tier of the base branch (the `dialecte.gate` of its `package.json` at the tip), with the lot's own scripts. With no base branch or no `package.json` there, it runs the lot's own steps and prints one line naming why. The hand-over card and the rehearsal plan read the same tier; outside a lot nothing changes. If the base branch tip's gate is one this cli cannot read, the commit is refused naming the base branch tip; contrib in a lot is not refused by it.
