### Changed

- `dialecte tdd red` is refused before any run (exit 1, nothing recorded) while the lot adds a source file outside a test folder that imports a test runner module or test code, directly or through another such file, and no receipt holds it yet. It names each file and the module that makes it test code, and the move into a test folder. A file production code of the change imports, a file in a declared production folder, a setup file and a file a receipt already holds are not named.
