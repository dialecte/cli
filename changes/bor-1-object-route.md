### Fixed

- A refusal over a git object that cannot be read no longer says to remove its file. A permission problem says to
  restore the permissions. A damaged object of a tree the lot recorded, that no branch, worktree, stash or index holds,
  says to move the file to `dialecte-damaged-objects/` in the git folder; one that is held, or where git cannot tell,
  says to leave it and send the refusal to the person who runs the lots.
