/** A config file that is not YAML: `{code}` the YAML library's error code (never its message, which quotes the file). */
export const CONFIG_YAML_PROBLEM = 'not valid YAML ({code})'

/** A config file whose value or key uses a YAML alias (`*name`): settings never do, and the alias name is not printed. */
export const CONFIG_ALIAS_PROBLEM = 'uses a YAML alias, which settings do not use (ALIAS)'

/** A config file with a mapping key that is a list or a mapping: a setting name is a text, and the key is not printed. */
export const CONFIG_COLLECTION_KEY_PROBLEM =
	'has a key that is a list or a mapping (COLLECTION_KEY)'
