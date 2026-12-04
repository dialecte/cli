### Fixed

- `lot land`, `lot describe` and `lot approve` refuse, naming the path, when something other than a readable file stands at the lot's events path (a folder, a link to one, a link to nothing), instead of holding the texts to the tier names only: the names the lot's stations recorded could not be read, so nothing is pushed or sent. A lot with no events file is held to the tier names as before.
