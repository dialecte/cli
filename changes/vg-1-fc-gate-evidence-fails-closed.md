### Fixed

- `dialecte lot approve` refuses gate evidence it cannot read, a gate config that does not validate, and a gate config with no list that can record the tests, each naming the read (by its error code or kind, never the message) and the fix to make before approving again. Before, such a lot was approved without its gate part judged, and a root `dialecte.json` that was invalid or a missing step source judged the part against the default lists.
- Every gate verb refuses a `dialecte.gate` that is no object (null, a number, a text or a list) with a config error, where before the gate ran the default lists or crashed.
