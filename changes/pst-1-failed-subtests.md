### Fixed

- Under pytest 9, a case with a failed subtest (the `subtests` fixture or `self.subTest`) is failed for `dialecte tdd`. It was read as passed, so `tdd green` recorded it green when another case failed, and `tdd red` could not record it. A case whose body fails is no longer read as passed when a subtest passes in a fixture's teardown.
