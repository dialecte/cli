### Fixed

- `lot status` and `lot prime` no longer name a review round the station start then refuses. The walk now starts at the highest reviewed round: a round below it is not asked, and neither is a round with a snapshot and no completed reviewer run below the highest snapshot round. Before, a round that asked a fix no fixer ran stayed the walk's next after later rounds were reviewed, and a snapshot taken out of order named the reviewer of the older round; both starts were refused as not the current round. The walk and the start check now read the current round from one place.
