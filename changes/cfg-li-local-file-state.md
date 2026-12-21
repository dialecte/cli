### Fixed

- A `.dialecterc.local` that git tracks, does not ignore, or cannot judge is refused whole: its settings are not read, and `config check`, `config list` and `corpus list` name the file with the reason on line 0, and host selection does not read the file's `host`. A tracked file says to untrack and ignore it, an unignored one names the line `/.dialecterc.local*` to add to `.gitignore` or `.git/info/exclude`. Before, such a file was read like any other, and its personal values could be committed by the next `git add .`. A file git ignores, and an absent one, read as before.
