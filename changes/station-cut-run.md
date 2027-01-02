### Fixed

- A `runner run` station whose turn was cut short (interrupted, stalled, stopped, over budget or ended by an error) records and prints its tokens as at least what was seen, never as an exact count: an agent can report zero for a cancelled turn.
