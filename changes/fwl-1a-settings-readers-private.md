### Fixed

- `corpus` and the commands that select the host (`lot land`, `lot describe`) no longer fail with the YAML library's text on a `config.yml` that uses an alias or holds a list or a mapping as a key. `corpus` refuses the file on its line with a short fixed text (the error code for a file that is not YAML), exit 2, and host selection ignores the file. No entry of a refused file is used, and no text of the file is printed.
- The old forbidden-words file's refusal names the line of the missing word, never the word itself (not wired to a command yet).
