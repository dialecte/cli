### Added

- `lot station <id> skip <station> --step <n>|--round <n> --by <who> --reason <why>`: a person, from the main checkout, signs the skip of the walk's next test review or review; one line lands in the lot's `station-skips.jsonl`, the walk reads it as that station's approve, and `lot status`, `lot report` and the hand-over card name each skip with its signer and reason. Only `test-reviewer` and `reviewer` are skipped, only while the walk names them next; every refusal exits 2 and writes nothing.

### Changed

- `lot station start` follows the walk: a start of a station other than the one `lot status` names next (or a step station without its `--step`) is refused, exit 2, nothing written, naming the expected station and its why, and the skip line for a review a person may skip. The walk's own station, a retry, a back-edge, a test-writer re-entry of a brief step, the station that repairs a failed check, a name outside the walk and a simulated lot start as before; a start the check accepts carries `ordered: true`, and a `--from` file holding `ordered` is refused.
- `lot land` and `lot approve` (and `lot review`'s approve line) refuse a lot whose first station start carries the `ordered` mark while its walk still asks for a step station or holds an open run; lots started before this change land as before.
- The routes that send a lane to the test station (`lot accept --by`, `lot revised`, the red-receipt refusal) now name `lot station <lot> start test-writer --step <n>`.
- An `implementer-strong` run is placed by the walk as the implementer's, and its end line keeps its own name.
