### Changed

- In the cli's own package, a gate step that runs an npm script whose script is one cli source call (such as `skills check`) now runs the cli running the gate, not the lot's own source. A script that runs other npm scripts runs as written, its line carrying a note.
