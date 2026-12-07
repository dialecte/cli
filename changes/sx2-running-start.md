### Fixed

- The station walk keeps an open start running until a later station start supersedes it: an end of another run, a snapshot or a check no longer closes it, and `dialecte lot status` names its end command.

### Added

- `dialecte lot station <lot> end` names, in one line, an edit station (test-writer, implementer, fixer) whose start stays open after the end, with its end command. Under `--json` the answer gains `open { station, run, at, end }`, or `openWarning` when the open start could not be read; the end itself is written and answers exit 0 either way.

### Changed

- **Breaking:** an end of a review station (`reviewer`, `independent-reviewer`) needs `--verdict <word>` (also from a `--from` file), or a non-zero `--exit` for a run that failed; without either it is refused (exit 2, nothing written), naming the words. The printed review end commands (the `next` after a review start, the end command of `lot status` and `lot report`) now name `--verdict <word>`.
