### Changed

- **Breaking:** `dialecte lot station <lot> start <station>` and `dialecte lot snapshot` are refused (exit 2, nothing written) while a test-writer, implementer or fixer station of the lot is open: the line names it and its end, `dialecte lot station <lot> end <station> --run <run>`. A repeated `--event` start still answers its first event, and an open station never makes an end refused.
