### Fixed

- `lot land` pushes exactly the commit it judged: a commit made on the lot's branch while the landing runs is refused (it stays on the branch, nothing is pushed, no landing is recorded) instead of being pushed unjudged, and the head `landing.json` records is the head origin holds.
- `lot land` conflict refusals name the route of the lot's shape: a linear lot is rebased by hand (`git rebase origin/<base>`, resolve, `dialecte tdd green`, land again) and never gets origin merged into it, a lot that holds a merge merges origin again, and a stacked lot's rebase conflict names its by-hand rebase.
