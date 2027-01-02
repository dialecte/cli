### Added

- `dialecte lot report --json` says for each run which model served it (`servedModel`), whether it is the one the run
  set (`served`) and what it cost in one vendor-neutral index (`costIndex`), summed per station. `totals` holds the
  lot's `costIndex`, and `costWeights` the weight per tier it was computed with.
- `dialecte lot report` shows the served model in the model column, with the asked one behind it when they
  differ, and the lot's cost index on the agents line when some run has one.
