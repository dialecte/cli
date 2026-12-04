### Fixed

- `dialecte gate --fast`, `--full` and `--hook` run a step mirrored from the repository's CI check job as CI does: the workflow's cli invocation as written, an installed invocation (`npx --no-install dialecte`) as the repository's own `node_modules/.bin/dialecte`, failing the step with `npm ci` named when it is absent, never the gate's own cli nor its template. A listed `dialecte` step no longer stands in for the check job's installed one: `rules (CI)` now runs too. The line of an installed step carries `(dialecte <version>, installed)` before `(from CI check)`.
- The command hashes of the fast, full and hook lists change for a repository with a CI check job: open lots there rerun `gate --fast` once after the cli is rebuilt. No record or output shape changes.
