### Fixed

- `dialecte tdd green` refuses a case with a red receipt that the run gave no verdict in its project, at every green that runs its file: its file failed to load there, it was skipped, or its project does not run the file. Each such case gets a `refused` line naming the case and the project and the route (fix the load, then `tdd green`), the run exits 1, and no receipt is written for it. Before, such a case was dropped without a line and the run exited 0, a false green.
