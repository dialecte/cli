### Fixed

- `lot prune`, `lot close` and `worktree prune` no longer read a git read that failed, or a reflog that reads damaged, as nothing lost. The branch, worktree or review throwaway is kept, naming the read and the file, with its route: the verb to run again once git reads it, or, for damaged data, the command that deletes it anyway. A path holding a space is quoted in that command.
- A commit of a landed lot whose change the landed tip holds, its lines moved by the rebase at land, is no longer counted as lost, so the lot's branch is deleted.
- A command that forces a worktree's removal is printed only when nothing else keeps it: ignored files and lot files not archived yet are named instead.
- A binary change that never landed is no longer read as one the branch or the base already holds.
- A worktree with a relative `gitdir` whose folder is gone is read, and one missing its `.git` file is kept, never read as holding nothing.
- A commit counts as landed only when a landed commit carries the same change and replaying it on that commit's parent gives the same tree (git 2.40 or later, else the item is kept): one edit in two identical blocks no longer vouches for both.
- A worktree whose `.git` is not a file is kept.
