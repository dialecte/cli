### Fixed

- `dialecte tdd red` now sees what a change adds wherever it adds it: a new key of an exported object or enum as well as a new export, also in a constants or types file that also changes or removes something, and when a helper reads it. A case the base cannot run for such a name or key is recorded revised under its own `lot revised` entry, and the refusal names that entry, also when there is none yet.
- A new export of such a file no longer refuses every case of the test file that reads it: only a case that reads it itself is refused, and the refusal says to write the value in the test.
