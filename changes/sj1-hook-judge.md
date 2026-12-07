### Changed

- The commit hook runs the cli named by `DIALECTE_JUDGE`, else the main checkout's build, never the change's own source. A missing build refuses the commit and names `npm run build` in the main checkout.
