### Changed

- `dialecte lot start` and `dialecte lot brief` refuse a commit title holding a path, a link, a reference, a forbidden word or a plan entry id, as they already do for the summary and the steps.

### Fixed

- `dialecte lot brief` writes the new brief and its record in one hold of the lot's record lock. A call that meets a held lock, or a stored brief another call changed since it was read, writes nothing and says so. A write stopped partway is finished by the next one.
- A lot command that reads the brief while it is being written reads the lot once more before it calls the lot damaged.
