### Changed

- `dialecte lot station <lot> end <station>` is refused (exit 2, nothing written) for a word outside its station's row (a reviewer takes `approve` or `fix-then-repass`, a test-reviewer `approve` or `back`, and so on; `failed` and `limit`, which run the station again, are held by every row), for a test-reviewer, reviewer or independent-reviewer end with no word and no non-zero `--exit`, and for a word other than `failed` or `limit` given with a non-zero `--exit` (a run that failed carries no verdict). A test-reviewer end with no verdict is no longer accepted at exit 0.
- The `end` line that `lot station start` and `lot status` print for a judging station shows its own words: `--verdict <approve|fix-then-repass>` for a reviewer or independent-reviewer, `--verdict <approve|back>` for a test-reviewer, instead of `--verdict <word>`.

### Fixed

- `lot status` and `lot start` no longer stop at `unknown` when a stored reviewing end has no word of its station. A reviewer round that ended without `approve` or `fix-then-repass` is passed: the next round is named (its snapshot, its reviewer, or the round-cap question), and a test review or an independent review that ended without its word is named again on the live tree. A passed round is never read as approved.
- `lot station <lot> start reviewer`, `fixer` and `adjudicator` for a passed round are refused with the next round's legal step (its reviewer start, the cap go-ahead it needs, or its snapshot) instead of a repeated run or a fixer after a verdict-less end.
