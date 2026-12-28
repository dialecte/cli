### Changed

- A review fixer (or adjudicator) that changed nothing no longer asks for the whole `tdd green` again: the last passed whole green before it proves the claim when the tree, the lot and gate bases, the hook list, the `file:` dependencies, the cli version and the lot's declarations are the same, and no later `tdd red` or failed `tdd green` stands.
