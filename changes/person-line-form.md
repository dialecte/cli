### Fixed

- `orchestrate person-lines` and `orchestrate turn-input` call a line ready only when it is exactly `cd <absolute path> && dialecte lot ...` (or `npx --no-install dialecte` in a folder that installs `@dialecte/cli`, or `node` with the cli's own file). Another command before `lot approve`, a `$`, a backtick, a character that does not show, a `..` in the folder, any other shell syntax outside quotes, and a `-h` or `--help` that would only print the help are refused with their reason. A line of another program was `not checked` and is now refused.
