### Fixed

- A `git` that is ended by a signal before it has read its input is reported as `ended by <signal>`, not as a pipe error (`EPIPE`).
