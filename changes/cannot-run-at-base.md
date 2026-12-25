### Fixed

- Under an exact `lot revised` entry, `tdd red` now records a case the lot base cannot run as revised, for new and for changed cases alike. The base cannot run a case when it cannot load the test file for a module the lot adds, when its production lacks a name the lot adds and the test reads, or (as before, now recorded revised too) when it lacks a git-ignored input. The line printed under the case names the file, the names and the file the lot adds that it could not find. A file or glob entry still sends the case to the base and is refused with the exact-entry route.
