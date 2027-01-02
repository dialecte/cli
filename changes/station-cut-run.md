### Fixed

- A `runner run` station that was cut short, or had a turn cut short (interrupted, stalled, stopped, over budget or ended by an error), marks its tokens `(partial)` and records them as a lower bound (`≥` in `lot report`), never as an exact count: an agent can report zero for a cancelled turn.
