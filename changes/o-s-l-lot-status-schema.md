### Changed

- `lot answer --json` prints `{ schema, recorded, next, also, status }`: the lot's status is nested as `status` (unmodified, with its own `next` and `also`), and `next` is the wait line with `also` empty at the top level. It was the lot's status with `recorded` added and `next` and `also` replaced. The text form is unchanged.
- Every `--json` document of `lot status`, `lot wait` and `lot stop` carries `schema: 1`, and so does every lot exit printed by the shared lot exit writers: a usage error, a refusal, a failure or a damaged lot, the refusals of the cli floor of `lot`, `tdd` and `handover` included. The error, refused and failed outputs of `lot start` itself are unchanged.
- Three schemas now ship with the package: `lot-answer.schema.json`, `lot-exit.schema.json` and `lot-status.schema.json`. `prime.schema.json` refers to `lot-status.schema.json`, so a consumer of the prime output needs `lot-status.schema.json` and the schemas it refers to; `station.check` is now one of a fixed list of names.
- The `keep`, `report` and `design` outputs take their shapes from `lot-status.schema.json`.
- `lot stop` answers as the lot stands after the stop: a lot damaged after the stop answers damaged (exit 6), a lot gone answers no lot (exit 2), in the text form (the stop's lines first) and under `--json`.
