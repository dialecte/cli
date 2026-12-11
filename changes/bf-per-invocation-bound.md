### Fixed

- The base run of `tdd red` no longer refuses a case as timed out that never ran out of time: with CI's vitest projects, the second vitest run (the files no CI project holds) used to get only what the first run left of the bound, often nothing; each runner invocation now has the whole bound. A runner that had already exited when its timer fired is no longer reported timed out. A real loop is still refused at its bound, and its processes are still killed.
