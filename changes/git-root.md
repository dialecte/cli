### Fixed

- `lot prune` and `lot close --feature` no longer die on a lot whose repository is gone (moved or renamed): the lot is listed as `<lot> (<state>, repository gone: <path>)`, nothing of it is touched, and the other repositories carry on. `lot close --feature` then exits 1.
- A git that did not run is named instead of a `TypeError`: a folder that is no longer there reads `git <args>: no folder <folder>`, a spawn that did not start gives its own error, and a killed git reads `git <args>: ended by <signal>`.
