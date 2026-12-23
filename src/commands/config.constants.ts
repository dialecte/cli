/** The texts and options of `dialecte config` (33CF section 4). A `{name}` is filled by the command. */
/** The flags `config` takes, without the dashes. */
export const CONFIG_FLAGS = ['json'] as const

/** A key outside the registry (`get`, `set`; exit 2): `{key}` the key as given. */
export const CONFIG_UNKNOWN_KEY = "config: unknown key '{key}'"

/** A key with no value (`get`; exit 1): `{key}` the key as given. */
export const CONFIG_NOT_SET = '{key}: not set'

/** No file anywhere (`list`): `{projectFile}`, `{personalFile}`. */
export const CONFIG_NO_SETTINGS = 'no settings (project {projectFile}, personal {personalFile})'

/** `check` without a finding: `{projectFile}`, `{personalFile}`. */
export const CONFIG_CHECK_OK = 'config check: ok ({projectFile}, {personalFile})'

/** The mark of a `check` finding line. */
export const CONFIG_CHECK_MARK = '✗'

/** The mark of a `list` finding line and of a note. */
export const CONFIG_NOTE_MARK = '!'

/** A key `.dialecterc.local` does not keep (`set`; exit 2): `{key}`, `{home}` the line naming the file that holds it. */
export const CONFIG_SET_NOT_LOCAL =
	'config set: {key} is not kept in .dialecterc.local: {home}; nothing written'

/** Where a project key lives: `{projectFile}`. */
export const CONFIG_SET_PROJECT_HOME =
	'a project key lives in {projectFile}, committed with the code'

/** Where a policy key lives: `{policyFile}` the policy file, named by its place when git located it. */
export const CONFIG_SET_POLICY_HOME = 'a policy key lives in {policyFile}'

/** The policy file named by its place: `{file}`. */
export const CONFIG_POLICY_FILE_AT = 'the policy file {file}'

/** The policy file named without a place (no repository to hold one). */
export const CONFIG_POLICY_FILE_ANYWHERE = 'the policy file'

/** Where a personal key lives that a `repos:` entry may hold: `{personalFile}`. */
export const CONFIG_SET_PERSONAL_HOME =
	'it lives in the personal config.yml {personalFile}, its top level or its repos: entry, never in a checkout'

/** Where a personal key lives that only the top level holds: `{personalFile}`. */
export const CONFIG_SET_PERSONAL_TOP_HOME =
	'it lives in the top level of the personal config.yml {personalFile}, never in a checkout'

/** No repository holds a checkout top (`set`; exit 2). */
export const CONFIG_SET_NO_REPOSITORY =
	'config set: no git repository here: .dialecterc.local sits at the top of a checkout; nothing written'

/** A repository whose git folder is no `.git` folder at a checkout top (`set`; exit 2). */
export const CONFIG_SET_NO_LOCAL_FILE =
	'config set: this repository keeps no .dialecterc.local (its git folder is not a .git folder at the top of a checkout); nothing written'

/** Git cannot read the repository (`set`; exit 2): `{reason}` git's first line. */
export const CONFIG_SET_GIT_UNREADABLE =
	'config set: git cannot read this repository: {reason}; nothing written'

/** The filesystem refused the write (`set`; exit 2): `{file}`, `{code}` the error's code. */
export const CONFIG_SET_CANNOT_WRITE = 'config set: cannot write {file}: {code}; nothing written'

/** The local file is a symbolic link (`set`; exit 2): what it is, after `config set: {file} is `. */
export const CONFIG_SET_LOCAL_IS_LINK =
	'a symbolic link, so the value would land where the cli cannot check it is never committed'

/** The local file is a folder (`set`; exit 2): what it is, after `config set: {file} is `. */
export const CONFIG_SET_LOCAL_IS_FOLDER = 'a folder'

/** The refusal of the local file (`set`; exit 2), before the writer suffix: `{file}`, `{problem}`. */
export const CONFIG_SET_LOCAL_FILE_REFUSED = 'config set: {file} is {problem}'

/** The policy file, or git's locating of it, refused whole (`set`; exit 2): `{file}`, `{line}`, `{problem}`. */
export const CONFIG_SET_POLICY_REFUSED = 'config set: {file}:{line}: {problem}; nothing written'

/** A value failing the key's check (`set`; exit 2): `{key}` as given, `{problem}` the check's. */
export const CONFIG_SET_BAD_VALUE = 'config set: {key}: {problem}'

/** A value holding a word of the forbidden list (`set`; exit 2); never names the word. */
export const CONFIG_SET_FORBIDDEN_WORD =
	'config set: the value holds a word of your forbiddenWords list; nothing written'

/** The forbidden words cannot be read (`set`; exit 2): `{file}`, `{line}`, `{problem}`; never names a word. */
export const CONFIG_SET_LIST_UNREADABLE =
	'config set: your forbiddenWords list cannot be read ({file}:{line}: {problem}), so the value cannot be checked; nothing written'

/** The line a problem of the reader of the forbidden words is printed at: it has none, it is a file. */
export const CONFIG_SET_LIST_LINE = 0

/** A written value: `{key}`, `{file}`. */
export const CONFIG_SET_WRITTEN = 'config set: {key} written to {file}'

/** The flag asking for JSON, without the dashes. */
export const CONFIG_JSON_FLAG = 'json'

/** The version of the JSON answers (`config-list.schema.json`). */
export const CONFIG_JSON_SCHEMA_VERSION = 1

/** The words each verb takes, the verb included. */
export const CONFIG_VERB_WORDS: Readonly<Record<'list' | 'get' | 'set' | 'check', number>> = {
	list: 1,
	get: 2,
	set: 3,
	check: 1,
}

/** The separator of a value line's three columns: the key, the value as compact JSON, the source. */
export const CONFIG_COLUMN_SEPARATOR = '  '

/** A source in a file: `{file}`, `{line}`. */
export const CONFIG_FILE_SOURCE = '{file}:{line}'

/** A source in a `repos:` entry: `{file}`, `{line}`, `{repo}`. */
export const CONFIG_REPO_SOURCE = '{file}:{line} (repos {repo})'

/** A source in the environment: `{variable}`. */
export const CONFIG_ENVIRONMENT_SOURCE = 'env {variable}'

/** A source on the command line: `{flag}`, the flag as typed. */
export const CONFIG_FLAG_SOURCE = 'flag {flag}'

/** A finding line: `{mark}`, `{file}`, `{line}`, `{key}`, `{problem}`. */
export const CONFIG_FINDING_LINE = '{mark} {file}:{line}: {key}: {problem}'

/** A finding line without a key: `{mark}`, `{file}`, `{line}`, `{problem}`. */
export const CONFIG_FINDING_LINE_NO_KEY = '{mark} {file}:{line}: {problem}'

/** A note line: `{mark}`, `{note}`. */
export const CONFIG_NOTE_LINE = '{mark} {note}'

/** A target file `set` cannot edit (D22; exit 2): `{file}`, `{line}`, `{problem}` the reader's. */
export const CONFIG_SET_UNUSABLE_FILE =
	'config set: {file}:{line}: {problem}; fix the file first, nothing written'

/** The line `run` prints when `runConfig` throws: `{kind}` the error's name, never its message. */
export const CONFIG_UNEXPECTED_FAILURE = 'config: unexpected failure ({kind})'

/** The kind printed for a failure that is not an object with a string name. */
export const CONFIG_UNKNOWN_FAILURE_KIND = 'unknown'
