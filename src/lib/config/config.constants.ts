import { PACKAGE_JSON_FILE_NAME } from './find-old-homes.constants.ts'

import type { ConfigClass, ConfigFileKind, ConfigLayer, ConfigSourceKind } from './config.types.ts'

/** The file of the project layer, at the package root. */
export const PROJECT_CONFIG_FILE_NAME = '.dialecterc'

/** The markers of the package root a config call reads `.dialecterc` in, searched from the folder it runs in up. */
export const CONFIG_ROOT_MARKERS: readonly string[] = [
	PROJECT_CONFIG_FILE_NAME,
	PACKAGE_JSON_FILE_NAME,
]

/** The repository's personal settings file, at the main checkout's top. */
export const LOCAL_CONFIG_FILE_NAME = '.dialecterc.local'

/** The name of a repository's git folder: a common dir named so sits under the main checkout. */
export const GIT_FOLDER_NAME = '.git'

/** The interim policy file, kept in the git common folder. */
export const POLICY_FILE_NAME = 'dialecte-policy.json'

/** The folder of the personal layer inside the configuration folder of the machine. */
export const PERSONAL_CONFIG_FOLDER_NAME = 'dialecte'

/** The file of the personal layer inside its folder. */
export const PERSONAL_CONFIG_FILE_NAME = 'config.yml'

/** The one schema version both files carry. */
export const CONFIG_SCHEMA_VERSION = 1

/** The top-level key holding the schema version (not an entry). */
export const CONFIG_SCHEMA_KEY = 'schema'

/** The personal top-level key holding the per-repository overrides. */
export const CONFIG_REPOS_KEY = 'repos'

/** A URL scheme, `git+` forms included (`https://`, `ssh://`, `git+https://`). */
export const REMOTE_SCHEME = /^[a-z][a-z0-9+.-]*:\/\//i

/** A `file://` URL, a local origin compared as a path. */
export const FILE_URL_SCHEME = /^file:\/\//i

/** The leading slash before a drive letter in a `file://` URL's path (`/C:/x`): the drive. */
export const FILE_URL_DRIVE = /^\/([a-zA-Z]:)/

/** The scp form of a remote, `user@host:path`: the host and the path. */
export const REMOTE_SCP_FORM = /^(?:[^@/]+@)?([^:/]+):(.*)$/

/** The form of a remote by its scheme (lower-cased, without `://`); a scheme absent here gives no form. */
export const REMOTE_FORMS_BY_SCHEME: Readonly<Record<string, 'https' | 'ssh'>> = {
	https: 'https',
	http: 'https',
	'git+https': 'https',
	ssh: 'ssh',
	'git+ssh': 'ssh',
	'ssh+git': 'ssh',
}

/** The platforms whose file systems compare paths whatever the case. */
export const CASE_FOLDING_PLATFORMS: readonly NodeJS.Platform[] = ['win32', 'darwin']

/** How a problem names the file of each class and of each file that holds values. */
export const CONFIG_LAYER_FILE_LABELS: Readonly<Record<ConfigClass | 'local', string>> = {
	project: '.dialecterc',
	personal: 'the personal config.yml',
	policy: 'the policy file',
	local: '.dialecterc.local',
}

/** The file a value of each source kind is written in, as a problem names it (`repo` is a `repos:` entry of the personal file). */
export const CONFIG_SOURCE_FILE_LABELS: Readonly<Record<ConfigSourceKind, string>> = {
	project: '.dialecterc',
	personal: 'the personal config.yml',
	repo: 'the personal config.yml',
	local: '.dialecterc.local',
	policy: 'the policy file',
	environment: 'the environment',
	flag: 'a flag',
}

/** The layers that may set a key of each class, before the key narrows them. */
export const CLASS_SOURCES: Readonly<Record<ConfigClass, readonly ConfigSourceKind[]>> = {
	project: ['project'],
	policy: ['policy'],
	personal: ['personal', 'repo', 'local', 'environment', 'flag'],
}

/** The rank of each source when one key has values in several, highest first (the highest wins whole, D5). */
export const CONFIG_SOURCE_RANKS: readonly ConfigSourceKind[] = [
	'flag',
	'environment',
	'local',
	'repo',
	'personal',
	'policy',
	'project',
]

/** Every class, the default of `resolveConfig`. */
export const CONFIG_LAYERS: readonly ConfigClass[] = ['project', 'policy', 'personal']

/** The YAML files that hold values, in the order they are read. */
export const CONFIG_FILE_KINDS: readonly ConfigFileKind[] = ['project', 'personal', 'local']

/** The class each YAML file's values belong to. */
export const CONFIG_FILE_LAYERS: Readonly<Record<ConfigFileKind, ConfigLayer>> = {
	project: 'project',
	personal: 'personal',
	local: 'personal',
}

/** The place a finding names when the registry itself breaks its rule (line 0, like a place with no file). */
export const REGISTRY_FINDING_FILE = 'the key registry'

/** What the registry rule refuses: `{sources}`, `{layer}`, `{allowed}`, `{variable}`. */
export const REGISTRY_RULE_PROBLEMS = {
	outsideClass: 'sources {sources} leave its class {layer} ({allowed})',
	empty: 'sources is empty',
	variableOutsidePersonal:
		'names the variable {variable} but is a {layer} setting: only a personal setting reads the environment',
	environmentWithoutVariable: 'allows the environment layer but names no variable',
} as const

/** A second `repos:` entry naming a repository an earlier one names (D14); the repository is never named. */
export const DUPLICATE_REPOS_ENTRY_PROBLEM =
	'this repos entry names the same repository as an earlier entry: only the first is used'

/** The sides an owner of a hot file may hold. */
export const OWNER_SIDES: readonly string[] = ['read', 'write']

/** `.dialecterc.local` holds this repository's overrides already: a `repos:` entry in it is refused. */
export const LOCAL_REPOS_PROBLEM =
	"'repos' holds per-repository overrides of the personal config.yml; .dialecterc.local is already this repository's"

/** The members the policy file may hold at its top level. */
export const POLICY_MEMBERS = ['schema', 'settings', 'bounds'] as const

/** The problem of a policy file written for a later version of the format. */
export const POLICY_SCHEMA_UPGRADE_PROBLEM =
	'schema {value} is not the version this cli reads ({version}): upgrade the cli'

/** The problem of a policy file whose text is not strict JSON. */
export const POLICY_NOT_STRICT_JSON_PROBLEM = 'the policy file must be strict JSON: {reason}'

/** The problem of a policy file whose body is not an object. */
export const POLICY_NOT_OBJECT_PROBLEM = 'the policy file must be a JSON object'

/** The problem of a policy member that must be an object. */
export const POLICY_MEMBER_NOT_OBJECT_PROBLEM = "'{member}' must be an object"

/** The problem of a top-level member the policy file does not know. */
export const POLICY_UNKNOWN_MEMBER_PROBLEM =
	"'{member}' is not a member of the policy file (schema, settings, bounds)"

/** The problem of a key written more than once in one object of the policy file. */
export const POLICY_DUPLICATE_KEY_PROBLEM =
	"'{key}' is written more than once in one object: write it once"

/** The refusal of a flag for a key a resolution knows but does not read from a flag here: `{key}`. */
export const FLAG_NOT_READ_PROBLEM =
	"'{key}' cannot be set by a flag here: the command does not read this setting"

/** The refusal of a flag for a key no registry of the call names: `{key}`. */
export const FLAG_UNKNOWN_KEY_PROBLEM = "'{key}' cannot be set by a flag: no setting has this name"

/** The version of the policy file's own format. */
export const POLICY_SCHEMA_VERSION = 1

/** The problem of a policy file whose schema is not a number: it names the key, never the value. */
export const POLICY_SCHEMA_NOT_A_NUMBER_PROBLEM =
	'schema is no version number: this cli reads {version}'

/** The problem of a policy file that does not write its schema first. */
export const POLICY_SCHEMA_MISSING_PROBLEM = 'schema is missing: write "schema": {version} first'

/** The kinds of bound a policy file puts on a personal key path. */
export const BOUND_KINDS = ['max', 'min', 'oneOf'] as const

/** The finding place of an environment value (the variable named). */
export const ENVIRONMENT_FINDING_FILE = 'env {variable}'

/** The problem of a bound on a key that is not personal. */
export const BOUND_NOT_PERSONAL_PROBLEM =
	"'{path}' is a {layer} setting: only a personal setting can be bounded"

/** The finding of a bound on a key the registry does not hold. */
export const BOUND_UNKNOWN_KEY_PROBLEM = "'{path}' is not a personal setting (unknown key)"

/** The refusal of a value outside its bound. */
export const BOUND_REFUSAL =
	"'{path}' is outside its policy bound {kind} {limit} ({policyFile}:{line})"

/** The refusal of a value its bound cannot judge. */
export const BOUND_UNJUDGEABLE_PROBLEM =
	"'{path}' cannot be judged by {kind} {limit} (it is not {expected})"

/** What a bound kind judges, for the unjudgeable refusal. */
export const BOUND_EXPECTED: Readonly<Record<(typeof BOUND_KINDS)[number], string>> = {
	max: 'a number',
	min: 'a number',
	oneOf: 'a string, number, boolean or a list of them',
}

/** The problems of a bound that is no bound. */
export const BOUND_SHAPE_PROBLEMS = {
	notBound: "the bound of '{path}' must be an object holding max, min or oneOf",
	unknownMember: "the bound of '{path}' has {member}: a bound holds max, min or oneOf",
	notNumber: "the bound of '{path}' has a {kind} that is not a number",
	minAboveMax: "the bound of '{path}' has a min above its max",
	oneOfNotList: "the bound of '{path}' has a oneOf that is not a list",
	oneOfEmpty: "the bound of '{path}' has an empty oneOf",
	oneOfItem: "the bound of '{path}' has a oneOf item that is not a string, number or boolean",
} as const

/** The refusal of a flag for a key that is not personal. */
export const FLAG_NOT_PERSONAL_PROBLEM =
	"'{key}' cannot be set by a flag: flags set personal settings only"

/** The refusal of a flag for a personal key whose sources leave out `flag`. */
export const FLAG_NOT_ALLOWED_PROBLEM = "'{key}' cannot be set by a flag"

/** The finding place of a pack's key. */
export const PACK_FINDING_FILE = 'pack {name}'

/** The refusal of a pack key reusing a name an earlier key holds. */
export const PACK_KEY_CONFLICT_PROBLEM =
	"'{key}' is already a registry key: a pack cannot redefine it"

/** The finding place of a git failure that hides the policy file. */
export const REPOSITORY_FINDING_FILE = 'git'

/** The refusal when git cannot locate the policy file. */
export const REPOSITORY_UNREADABLE_PROBLEM =
	'the policy file cannot be located, so no policy or personal value is used: {reason}'

/** The message git gives when it searched up from a folder and found no repository (both discovery forms). */
export const NO_REPOSITORY_PATTERN =
	/fatal: not a git repository \(or any (?:of the parent directories|parent up to mount point)/i

/** The environment that keeps git's messages untranslated. */
export const GIT_MESSAGE_ENVIRONMENT: Readonly<Record<string, string>> = { LC_ALL: 'C' }

/** git's own switches that change how a pathspec reads: a person's `=1` of any would misjudge the local file's name. */
export const PATHSPEC_SWITCHES_OFF = {
	GIT_LITERAL_PATHSPECS: '0',
	GIT_ICASE_PATHSPECS: '0',
	GIT_GLOB_PATHSPECS: '0',
	GIT_NOGLOB_PATHSPECS: '0',
} as const

/** The pathspec magic that matches a name whatever its case (a case-insensitive file system finds the file under any). */
export const CASE_INSENSITIVE_PATHSPEC = ':(icase)'

/** `check-ignore` exits 0 for an ignored path and 1 for one no rule ignores; any other status is a failure. */
export const CHECK_IGNORE_EXIT = { ignored: 0, notIgnored: 1 } as const

/** The ignore line a person adds so git never offers the local file for a commit. */
export const LOCAL_FILE_IGNORE_LINE = `/${LOCAL_CONFIG_FILE_NAME}*`

/** Ends a refusal of the local file by the reader: what the cli does with it. */
export const LOCAL_FILE_READER_SUFFIX = '; its settings are not read'

/** Ends a refusal of the local file by the writer: what the cli does with the value. */
export const LOCAL_FILE_WRITER_SUFFIX = '; nothing written'

/**
 * Why the reader refuses a local file git does not judge safe, after `<file>:<line>: `: `{line}` the ignore line,
 * `{reason}` git's first line.
 */
export const LOCAL_FILE_STATE_PROBLEMS = {
	tracked: `tracked by git, so personal settings would be committed: untrack it (git rm --cached ${LOCAL_CONFIG_FILE_NAME}, at the top of the main checkout) and ignore it`,
	exposed:
		'not ignored by git, so personal settings could be committed: add the line {line} to .gitignore or .git/info/exclude',
	unreadable: 'not judged by git: {reason}',
} as const
