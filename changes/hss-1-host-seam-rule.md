### Changed

- `dialecte rules` judges the host seam in the cli package: a new `host-seam` rule (an error, no opt-out) reports a vendor's tool literal, an import across the seam, or a vendor's change-request noun outside its place, in the files the change touches; a change to the host folder's production files or to the rule itself judges the whole tree once. The unit test that scanned the cli's own sources is gone, so the test suite no longer reads every source file for it.
