### Fixed

- A git command run by the cli no longer follows `GIT_REFERENCE_BACKEND` or `GIT_NAMESPACE` from the environment it was started in, which could make it write branches into another repository or under a namespace; `GIT_QUARANTINE_PATH` and `GIT_ATTR_SOURCE` are ignored too.
