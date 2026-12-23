/** A config file that is not YAML: `{code}` the YAML library's error code (never its message, which quotes the file). */
export const CONFIG_YAML_PROBLEM = 'not valid YAML ({code})'

/** A config file whose value or key uses a YAML alias (`*name`): settings never do, and the alias name is not printed. */
export const CONFIG_ALIAS_PROBLEM = 'uses a YAML alias, which settings do not use (ALIAS)'

/** A config file whose value uses an explicit YAML tag (`!name`, `!!kind`): settings never do, and the tag is not printed. */
export const CONFIG_TAG_PROBLEM = 'uses a YAML tag, which settings do not use (TAG)'

/** A config file with a mapping key that is a list or a mapping: a setting name is a text, and the key is not printed. */
export const CONFIG_COLLECTION_KEY_PROBLEM =
	'has a key that is a list or a mapping (COLLECTION_KEY)'

/** The `schema` finding of a config file: `{kind}` the kind of value it holds (a `CONFIG_VALUE_KINDS` text, never the value), `{version}` the one version read. */
export const CONFIG_SCHEMA_PROBLEM =
	'schema holds {kind}, not the version this cli reads ({version})'

/** A `repos:` entry that is not a mapping: `{kind}` the kind of value it holds (never the value nor the repository). */
export const CONFIG_REPOS_ENTRY_PROBLEM = 'a repos entry holds {kind}, not a mapping of settings'

/** How a settings value is named in a finding: by its kind, never by its text. */
export const CONFIG_VALUE_KINDS = {
	number: 'a number',
	text: 'a text',
	boolean: 'a boolean',
	list: 'a list',
	mapping: 'a mapping',
	empty: 'no value',
	other: 'another kind of value',
} as const
