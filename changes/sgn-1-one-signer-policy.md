### Changed

- Every `--by` is read through one signer policy. A signer that labels itself an agent (`lot-session`, a station name, a name holding a word such as `claude`, `agent` or `orch`) no longer signs what a person or the orchestrator decides (`lot approve`, `lot design --approve|--waive`, `lot verify`, `lot unkeep`, `lot scope --add`, `lot start --overlap-ok` or below the class, `lot risk` below the class, `plan mark`, `handover run --not-a-lot`) nor what a person alone decides; the refusal names the line to run from the main checkout. A placeholder such as `<your name>` is refused everywhere.
- `lot scope --add` runs from the main checkout, and the scope guard prints that line.
- `lot decide <lot> <finding> fixed <round> [note]` now needs `--by <who>` (a person or the orchestrator), runs from the main checkout, and records the signer in `decisions.md`.
- `lot choice` refuses a decision that reads as a not-a-lot go-ahead, and `lot brief` checks its `--by` like the other verbs.
