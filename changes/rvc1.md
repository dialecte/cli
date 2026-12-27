### Changed

- A review now stands for the content it read. A station end records fingerprints of what the lot changes against its base (all files, and test code alone), a review's start records them too, and a review ending with a word of its own is refused when the change moved while it ran: put the files back, or end it with `--verdict failed` and review again. An end written without its fingerprints says why in one `!` line, also in `uncheckedLines` under `--json`.
