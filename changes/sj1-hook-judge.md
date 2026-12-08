### Changed

- The cli that judges a commit is the one `DIALECTE_JUDGE` names, else the main checkout's build, never the change's own source. A missing build refuses the commit and names `npm run build` in the main checkout; a `DIALECTE_JUDGE` naming a missing file refuses it and names the variable.
