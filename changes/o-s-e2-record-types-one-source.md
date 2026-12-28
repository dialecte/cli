### Changed

- **Breaking:** `dialecte lot design <id> --json` prints `{ schema: 1, design, verdict }`: the standing (`required`, `reasons`, `state`, `by`, `uncovered`) is now nested under `design`, under `lot-design.schema.json`.
- `dialecte lot keep|unkeep <id> --json` and `dialecte lot report --kept --json` print `schema: 1` beside their fields.
- The cli ships three more schemas: `lot-design.schema.json`, `lot-keep-decision.schema.json` and `lot-report-kept.schema.json`.
- `lot-status.schema.json` and `risk-line.schema.json` are tighter: `runner` is `manual` or `simulated`, and `effort.level` is one of the effort words of `risk-line.schema.json`.
