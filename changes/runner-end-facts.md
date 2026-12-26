### Added

- The end of a station run made by `dialecte runner run` records what the runner saw, in its `runner` field: how many prompts, answers and cancels readers of the relay sent, and whether the tokens are exact or a lower bound. `dialecte lot report` shows such a lower bound as `≥` and adds a `relay` line naming the runs a reader of the relay acted on.
