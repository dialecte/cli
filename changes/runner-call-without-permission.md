### Added

- A station run and a `dialecte runner judge` run also end with the outcome `unasked-call` when a tool call completed although its request was refused or not yet answered, a read or a search included, and when a shell command that was never asked for ran and exited with a failing code. What the call did is not undone.
