### Fixed

- `tdd red`, `tdd green`, `tdd status` and the gate's tdd step no longer read a run as clean when its runner ended
  non-zero and no case failed (a teardown, a `describe` hook, an unhandled error): the run is refused with the
  runner's exit and the error, and nothing is recorded. `tdd green` refuses such an error beside a failed case too.
- The runs of `dialecte tdd` measure no coverage, and a pytest file a conftest ignores is no longer imported.
