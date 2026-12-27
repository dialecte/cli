### Changed

- `dialecte tdd red` and `tdd green` name the way out when a run skipped every case of a test file under a run-time condition (a `skipIf` or `runIf` whose argument a run decides, such as a corpus that is not synced): the refusal reads `every case was skipped at this run by a run-time condition, not by the source: make the cases run here (sync the data they read, set what their condition reads), then run it again; a skipped case proves nothing`. A file the source skips (`.skip`, `.todo`, `skipIf(true)`) keeps `every case is skipped`. The file is still refused and never frozen.
