/** The word a failure message holds in the cases of `failureLineOf`: no printed line may hold it. */
export const MESSAGE_WORD = 'qzvalueword'

/** The environment variables a spawned cli keeps from the test's own: nothing but what finds `node` and git. */
export const KEPT_VARIABLES = ['PATH', 'GIT_CONFIG_GLOBAL'] as const

/** The line of `config list` with no setting anywhere: the two files it names, in a pattern. */
export const NO_SETTINGS_PATTERN =
	/^no settings \(project (.+)[\\/]\.dialecterc, personal (.+)[\\/]dialecte[\\/]config\.yml\)$/

/** The summary of `config` in the help, exactly as the map writes it. */
export const CONFIG_SUMMARY =
	'The settings in effect and where each comes from; set a personal value of this repository'

/** The four notes of `config --help`, exactly as the map writes them (the help wraps them). */
export const CONFIG_NOTES: readonly string[] = [
	'list - every value in effect, one line each: the key, the value as JSON, its source (file:line, a repos entry, env, flag); a private list (forbiddenWords, consumerNames) is named with its source and (private) in place of its words; then each finding and note as a ! line; exit 0 whatever it finds; --json (version 1, config-list.schema.json)',
	'get - one value and its source; a dotted path reads inside it (load.budget); a key not set exits 1 with what hides it: its own refusals and those of every file its sources read, and the policy file and git for a personal key',
	'set - writes a personal key of this repository to .dialecterc.local at the top of the main checkout (every linked worktree reads it), its comments, order, line endings and mode kept, through a temporary file renamed in place; the value is read as JSON when it is JSON (3, true, ["a","b"], {"budget":2}), else it is the text itself, never as YAML (a value starting with - goes after --: set editor -- --wait); refused, nothing written: a key not kept there (project and policy keys, forbiddenWords, consumerNames, corpora: the line names their file), no checkout top (outside git, a bare repository, a separate git folder), a .dialecterc.local that is a symbolic link, tracked by git, not ignored by git (the line names the ignore line to add) or unreadable, an unreadable policy file, a forbiddenWords list that cannot be read, a value holding one of its words, failing its check or its policy bound; no line ever holds the value or a part of it; config.yml (top level and repos:) is edited by hand',
	'check - every finding of the settings files and the old homes as a ✗ line, exit 1; else one ok line',
]
