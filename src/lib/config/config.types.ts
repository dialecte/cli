import type { HOST_VENDOR_NAMES } from '../host/host.constants.ts'
import type { PersonalModels } from '../models/model-tiers.types.ts'
import type { DialecteField } from '../package-json.types.ts'

/**
 * The settings class of a key (see the roadmap): `project` = code-judging (the committed `.dialecterc`), `policy` =
 * team-process (the policy file), `personal` = personal (`config.yml`, `.dialecterc.local`, environment, flags).
 */
export type ConfigClass = 'project' | 'policy' | 'personal'

/** The YAML files the reader handles. */
export type ConfigFileKind = 'project' | 'personal' | 'local'

/** The settings files the cli writes: every one but the committed `.dialecterc`. */
export type WritableConfigFile = Exclude<ConfigFileKind, 'project'>

/** What the writer answers: the value is written, or the file is refused (its finding; nothing written, never any text of the file). */
export type SetConfigOutcome = { written: true } | { refused: ConfigFinding }

/** The classes whose home is a YAML settings file (the policy file is JSON). */
export type ConfigLayer = Exclude<ConfigClass, 'policy'>

/** One key of the registry: its class, the layers that may set it, its variable, its check. */
export type ConfigKeySpec = {
	/** A top-level key: 'gate', 'load', 'editor', ... */
	key: string
	layer: ConfigClass
	/** Narrows the layers of the class (`CLASS_SOURCES`); absent: every layer of the class. */
	sources?: readonly ConfigSourceKind[]
	/** The variable that wins over every file. */
	environment?: string
	description: string
	/** A list of words `list` names by its source, never prints. */
	private?: true
	/** What is wrong with a value, undefined when it holds. */
	problemOf: (value: unknown) => string | undefined
}

/** How a remote origin is written: an `https://` URL, the scp form `user@host:path`, or an `ssh://` URL. */
export type RemoteForm = 'https' | 'scp' | 'ssh'

/** The host a remote origin names (lower-case) and how the origin is written. */
export type RepoRemote = { host: string; form: RemoteForm }

/** A repository's key, where it comes from, and its remote's host when the origin is a real remote. */
export type RepoKey = { key: string; from: 'remote' | 'path'; remote?: RepoRemote }

export type ConfigSource =
	| { kind: 'environment'; variable: string }
	| { kind: 'repo'; file: string; line: number; repo: string }
	| { kind: 'personal'; file: string; line: number }
	| { kind: 'project'; file: string; line: number }
	| { kind: 'local'; file: string; line: number }
	| { kind: 'policy'; file: string; line: number }
	| { kind: 'flag'; flag: string }

/** A layer that may set a key: where a value can come from. */
export type ConfigSourceKind = ConfigSource['kind']

export type ConfigValue = { key: string; value: unknown; source: ConfigSource }

export type ConfigFinding = { file: string; line: number; key?: string; problem: string }

export type ConfigContext = {
	/** The package root holding `.dialecterc`. */
	root: string
	environment: Readonly<Record<string, string | undefined>>
	platform: NodeJS.Platform
	home: string
	/** Defaults to CONFIG_KEYS. */
	keys?: readonly ConfigKeySpec[]
	/** The layers to resolve (default both); `['project']` skips the repository key (`repo` is then undefined). */
	layers?: readonly ConfigClass[]
	/** Values given by command-line flags, highest of every source; judged like any personal value. */
	flags?: readonly ConfigFlagValue[]
	/** Keys a pack adds after the base registry, in order; a conflicting or rule-breaking key is refused by its pack. */
	packs?: readonly SettingsPack[]
}

/** A named group of keys a package adds to the registry. */
export type SettingsPack = { name: string; keys: readonly ConfigKeySpec[] }

/** The registry a resolution reads: the base then each pack's accepted keys, and what the packs got refused. */
export type ComposedRegistry = { keys: ConfigKeySpec[]; conflicts: ConfigFinding[] }

/** A value a flag gave a key, with the flag as typed (`--editor`). */
export type ConfigFlagValue = { key: string; value: unknown; flag: string }

export type ResolvedConfig = {
	/** `<root>/.dialecterc` */
	projectFile: string
	personalFile: string
	/** The repository key; undefined when the personal layer is not resolved (`layers: ['project']`). */
	repo?: { key: string; from: 'remote' | 'path' }
	/** The policy file this resolution read: present when it exists and has no file-level finding. */
	policy?: PolicyIdentity
	/** One per key with a value, in registry order. */
	values: ConfigValue[]
	/** What every reader refuses. */
	refusals: ConfigFinding[]
	/** Refusals plus unknown keys (what check reports). */
	findings: ConfigFinding[]
}

export type ConfigEntry = { key: string; value: unknown; line: number }

export type ConfigRepoEntry = { repo: string; line: number; entries: ConfigEntry[] }

export type ConfigFileRead =
	| { missing: true; file: string }
	| {
			missing: false
			file: string
			entries: ConfigEntry[]
			repos: ConfigRepoEntry[]
			findings: ConfigFinding[]
	  }

/**
 * The project keys' values as their checks and `dialecterc.schema.json` describe them (`readProjectSettings`): the
 * keys of the registry's project layer, the shapes `DialecteField` already names reused (the settings-types test
 * pins both).
 */
export type ProjectSettings = {
	profile?: DialecteField['profile']
	baseBranch?: DialecteField['baseBranch']
	gate?: DialecteField['gate']
	contrib?: DialecteField['contrib']
	tdd?: DialecteField['tdd']
	references?: { allow?: string[]; patterns?: string[] }
	mutation?: Record<string, unknown>
	generatedDocs?: DialecteField['generatedDocs']
	risk?: DialecteField['risk']
	rebuiltIgnored?: DialecteField['rebuiltIgnored']
	tsconfig?: string
	namespace?: string
	entry?: string
	constantsDir?: string
	out?: string
	changelog?: DialecteField['changelog']
}

/** The personal keys' values as their checks and `config-yml.schema.json` describe them (`readPersonalSettings`): the keys of the registry's personal layer. */
export type PersonalSettings = {
	editor?: string
	/** The host vendor of a repository whose origin names none (a self-hosted host). */
	host?: (typeof HOST_VENDOR_NAMES)[number]
	load?: { budget?: number }
	personProcesses?: string[]
	forbiddenWords?: string[]
	consumerNames?: string[]
	corpora?: Record<string, { xsd: string; instances?: string }>
	models?: PersonalModels
}

/** The policy keys' values as their checks and `policy.schema.json` describe them: the keys of the registry's policy layer. */
export type PolicySettings = {
	/** Team-process hot files: a glob to its owner and, optionally, the side (read or write) it owns. */
	hotFileOwners?: Record<string, { owner: string; side?: 'read' | 'write' }>
}

/** What the settings reader finds through the git common dir: no repository, the files of one, or a git failure. */
export type RepositorySettingsFiles =
	| { outcome: 'none' }
	| { outcome: 'found'; policyFile: string; localFile?: string }
	| { outcome: 'unreadable'; reason: string }

/** What git says of the repository's `.dialecterc.local`: in its index, ignored, neither, or not judged. */
export type LocalFileState =
	| { state: 'tracked' }
	| { state: 'ignored' }
	| { state: 'exposed' }
	| { state: 'unreadable'; reason: string }

/** The identity of the policy file a resolution read: its place and the hash of its parsed body. */
export type PolicyIdentity = { file: string; digest: string }

/** One entry of the policy file's `bounds`: a dotted personal key path and its bound as written, on its line. */
export type PolicyBoundEntry = { path: string; bound: unknown; line: number }

/** What the policy file holds: nothing when it is missing; else its settings, bounds, findings and digest. */
export type PolicyFileRead =
	| { missing: true; file: string }
	| {
			missing: false
			file: string
			/** The sha256 of the stable JSON of the parsed body; absent when a file-level finding exists. */
			digest?: string
			settings: ConfigEntry[]
			bounds: PolicyBoundEntry[]
			findings: ConfigFinding[]
	  }

/** A value found at a key path, or none. */
export type ConfigPathValue = { found: true; value: unknown } | { found: false }
