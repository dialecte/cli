### Added

- Every receipt names the build that judged it, `judge: { version, commit, dirty, from }`: tdd receipts and freezes, a lot's accept, revision and retirement lines, gate, rules and quality records, and a lot's identity. A reused gate record names both its own judge and, under `reused`, the judge of the run that ran. A record written before names none. The ledger stays at version 3.

### Changed

- A build whose checkout's `src/` or `tsup.config.ts` as committed are no longer those it was built from runs no `tdd`, `gate` (every mode, the commit hook included), `lot` or `handover` verb, whatever repository it acts on (exit 2). The refusal says to run the command again, as a rebuild may be running after a merge, then to `npm run build`, then, while that build fails, to run the checkout's own sources (`node <checkout>/src/cli.ts <command> …`, named by `DIALECTE_JUDGE` for the commit hook). An installed cli and a run from the sources are never stale. Each of the four commands' help states the rule.
