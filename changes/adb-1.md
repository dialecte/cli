### Fixed

- `npm run build` in the cli's checkout no longer leaves `dist/` missing while it runs, so a `node dist/cli.js` command started during a build no longer fails for want of the bin. The build writes a folder of its own and, once it succeeds, renames its files over those of `dist/` (`cli.js` last) and deletes the files it no longer has; a failed build leaves `dist/` as it was. The `post-merge` hook now runs this same build with no swap of its own. `--watch` without an out folder is refused: run `npm run dev`.
