### Added

- A `dialecte runner judge` run gives no answer when a tool call completed that the agent never asked for: the turn is cancelled, the run ends as failed with the outcome `unasked-call`, and the exit code is 1. Reads, searches, thoughts and skill loads are exempt, as in a station run. What the call did is not undone.
