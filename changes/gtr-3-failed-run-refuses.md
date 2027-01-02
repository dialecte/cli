### Fixed

- A `dialecte tdd green` whose run fails outside its cases (a failing `beforeAll`, a teardown) records the closed cases it ran as refused, a skipped case left as it was: the gate and the commit hook no longer pass them on an earlier green. Run `dialecte tdd green` again once it is fixed.
