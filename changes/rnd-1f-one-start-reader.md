### Fixed

- `dialecte lot station <lot> end <station> --run <run>` reads the start of a run like every other reader of the station log, by the start's `run`; a hand-edited start whose `run` is not its id is no longer found by its id.
