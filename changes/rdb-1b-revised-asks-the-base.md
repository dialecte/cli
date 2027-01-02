### Fixed

- `tdd red` asks the lot base for every case it records `revised`, not only for a case the base does not hold: the
  receipt holds what the base answered. The case stays `revised` whatever the answer.
- A case red, green and red again whose test code then changed is judged on the lot base under an exact `lot revised`
  entry: red there is a red, flagged `red on base`; passing there is refused. Without that entry it is refused as
  before, and the line now names the command that sends it there.
- `tdd red`, `tdd green`, `tdd status`, the gate and the hand-over card say what the lot base answered for a
  `revised` case in the same words, and `tdd status --json` holds them in `revision`.
- The base's answer no longer stands once the test code or the lot base changed after it was asked: every surface
  says so, and the next `tdd red` asks again, as it does for a `revised` receipt with no answer.
- The hand-over card lists a case its `revised` entry made red on the base, with the entry's reason and `red on
  base`, and no longer calls that entry unused.
