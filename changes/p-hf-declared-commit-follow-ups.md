### Fixed

- The commit hook's overlap refusal names the path two entries of the commit list share and both entries.
- A partial commit holding a path staged and then changed back to the lot base on disk is refused for that, no longer as an entry cut in two.
- `gate --commit-msg` follows git's cleanup default when `commit.cleanup` is unset: comment lines are stripped only when an editor ran, not for `git commit -m`, `-F` or `-C`. A `commit.cleanup` value outside git's documented set strips nothing.
- `gate --commit-msg` no longer opens the check store.

### Changed

- The commit hooks judge with the main checkout's build (`dist/cli.js`). The `post-merge` hook rebuilds it after a pull; a checkout without that hook (hooks not installed by `npm install`) runs `npm run build` in the main checkout after pulling, else its commits are judged by the build it had.
