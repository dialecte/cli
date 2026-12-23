# dialecte config

<!-- dialecte-reference: generated from the command map by npm run doc:generate; edit the map, not this block -->

The settings in effect and where each comes from; set a personal value of this repository

```text
config - The settings in effect and where each comes from; set a personal value of this repository

  dialecte config list [--json]
  dialecte config get <key> [--json]
  dialecte config set <key> <value>
  dialecte config check [--json]

  list - every value in effect, one line each: the key, the value as JSON, its source (file:line, a
         repos entry, env, flag); a private list (forbiddenWords, consumerNames) is named with its
         source and (private) in place of its words; then each finding and note as a ! line; exit 0
         whatever it finds; --json (version 1, config-list.schema.json)
  get - one value and its source; a dotted path reads inside it (load.budget); a key not set exits 1
        with what hides it: its own refusals and those of every file its sources read, and the
        policy file and git for a personal key
  set - writes a personal key of this repository to .dialecterc.local at the top of the main
        checkout (every linked worktree reads it), its comments, order, line endings and mode kept,
        through a temporary file renamed in place; the value is read as JSON when it is JSON (3,
        true, ["a","b"], {"budget":2}), else it is the text itself, never as YAML (a value starting
        with - goes after --: set editor -- --wait); refused, nothing written: a key not kept there
        (project and policy keys, forbiddenWords, consumerNames, corpora: the line names their
        file), no checkout top (outside git, a bare repository, a separate git folder), a
        .dialecterc.local that is a symbolic link, tracked by git, not ignored by git (the line
        names the ignore line to add) or unreadable, an unreadable policy file, a forbiddenWords
        list that cannot be read, a value holding one of its words, failing its check or its policy
        bound; no line ever holds the value or a part of it; config.yml (top level and repos:) is
        edited by hand
  check - every finding of the settings files and the old homes as a ✗ line, exit 1; else one ok
          line

exit codes:
  0  list: whatever it finds; get: the value; set: written; check: no finding
  1  get: the key is not set; check: a finding; an unexpected failure (one line naming its kind)
  2  usage, an unknown key, a refused set (nothing written)
e.g. dialecte config get load.budget
```

Verbs: `list`, `get`, `set`, `check`

Flags: `--json`
<!-- /dialecte-reference -->
