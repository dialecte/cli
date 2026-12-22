### Added

- When the policy file's `hotFileOwners` lists a file that the own work of two open lots both changes (main's changes between their bases do not count), `lot forecast` and the gate name the file and its owner: on a clean pair the second lot to land rebases; on a held pair the owner decides the land order. A policy file that cannot be read holds such pairs as unknown instead of reading them clean. The JSON output of `lot forecast` and the gate carries the entries as `hot`.
