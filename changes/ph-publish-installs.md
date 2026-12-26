### Fixed

- The publish job of `dialecte ci sync` installs the locked dependencies on every publish, not only on a build-cache miss: `npm publish` runs the package’s lifecycle scripts.
