### Fixed

- `lot status` and `lot prime` no longer name a round start that `lot station start` refuses as run already or passed when a reviewer, fixer or adjudicator had two ends in one round and its last end failed after a completed one: the walk and the start check both count the station by its last completed end. An adjudicator start is no longer refused for a missing disagreement when a fixer end failed after a completed `disagreed` one.
