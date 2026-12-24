### Changed

- A red case waiting for its green whose helper or test file changed since its red can now be declared with `lot revised`: a file or glob entry naming its test file or a changed file of its test code covers it, and `tdd red` judges it once on the lot base, together with the run's other base cases. A case red there is flagged `red on base`; without an entry the red is refused naming the changed files. An exact entry sends the case to the base too, and records it revised when the base cannot run it.
- `tdd green` no longer finishes a red that a sibling's freeze outdated: it refuses the case, since its red no longer proves its test code, and tells you the route: in a test-writer station declare it with `lot revised <case> <reason>`, then run `tdd red`.
