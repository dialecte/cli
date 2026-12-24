### Changed

- Every recorded pid is now judged by its pid and its start time: a process that holds the pid but started at another time is a reused pid, not the writer. A reused pid no longer keeps a hand-over run alive.
- A hand-over writer that cannot be confirmed (a process holds its pid, but its start time cannot be compared) refuses the hook with `could not confirm writer {pid}: {reason}`, closed by `; run again` when a second run can clear it (not when the platform cannot read start times).
- A leftover lock naming this process's own pid (a crashed holder whose pid was reused) is now taken instead of failing.
- The gate hook no longer answers test steps from an older cli's record that holds no step hashes: those steps run.
- The gate sequence's lock is released, and numbered under, only by the run that holds it: a lock another process put in its place is left alone, and a run that finds the lock is no longer its own is not on record.
- A gate run that finds the sequence's lock held by a live process that recorded no start time refuses, naming the process and the lock, and says to remove the lock if that process is not running this cli.
- `gate`: a run refused by the sequence's lock exits 1 and a commit hook keeps its steps' exit.
- The start time of a process is read on Windows too.

### Fixed

- A gate record is never written past a holder of the sequence's lock.
