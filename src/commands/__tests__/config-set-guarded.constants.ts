/** The texts and files of the guarded `config set` tests: whole lines, written out, never composed from production constants. */

/** The writer's end of a refusal: what the cli does with the value. */
export const NOTHING_WRITTEN = '; nothing written'

/** Why a local file git tracks is refused, as `set` prints it after `{file} is `. */
export const TRACKED_PROBLEM =
	'tracked by git, so personal settings would be committed: untrack it (git rm --cached .dialecterc.local, at the top of the main checkout) and ignore it'

/** Why a local file no rule ignores is refused, with the real ignore line. */
export const EXPOSED_PROBLEM =
	'not ignored by git, so personal settings could be committed: add the line /.dialecterc.local* to .gitignore or .git/info/exclude'

/** The refusal of a local file that is a symbolic link, after `config set: {file} is `. */
export const LINK_PROBLEM =
	'a symbolic link, so the value would land where the cli cannot check it is never committed'

/** The refusal of a local file that is a folder, after `config set: {file} is `. */
export const FOLDER_PROBLEM = 'a folder'

/** The text the local file of a case holds when it holds one. */
export const LOCAL_TEXT = 'schema: 1\neditor: vim\n'

/** A policy file bounding `load.budget` to 4, the bound on line 4. */
export const BUDGET_BOUND_POLICY =
	'{\n  "schema": 1,\n  "bounds": {\n    "load.budget": { "max": 4 }\n  }\n}\n'

/** A policy file bounding `personProcesses` to the list value `zsh`, the bound on line 4. */
export const PROCESSES_BOUND_POLICY =
	'{\n  "schema": 1,\n  "bounds": {\n    "personProcesses": { "oneOf": ["zsh"] }\n  }\n}\n'

/** A policy file written for a later version of its format, on line 2. */
export const POLICY_SCHEMA_TWO = '{\n  "schema": 2\n}\n'

/** A policy file writing `schema` twice, the repeat on line 3. */
export const POLICY_REPEATED_KEY = '{\n  "schema": 1,\n  "schema": 1\n}\n'

/** The problem of the policy file of `POLICY_SCHEMA_TWO`, on line 2. */
export const SCHEMA_TWO_PROBLEM = 'schema 2 is not the version this cli reads (1): upgrade the cli'

/** The problem of the policy file of `POLICY_REPEATED_KEY`, on line 3. */
export const REPEATED_KEY_PROBLEM =
	"'schema' is written more than once in one object: write it once"

/** The text of an ignore rule for the local file, as a `.gitignore` holds it. */
export const GITIGNORE_TEXT = '/.dialecterc.local*\n'
