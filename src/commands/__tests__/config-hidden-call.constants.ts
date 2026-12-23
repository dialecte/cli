/** The version of the settings files that this cli does not read: every refusal case writes it. */
export const OTHER_SCHEMA_FILE = 'schema: 2\neditor: zed\n'

/** A policy file of another version, strict JSON, its `schema` on line 2. */
export const OTHER_SCHEMA_POLICY = '{\n  "schema": 2\n}\n'

/** A policy file holding a team value: `hotFileOwners` on line 4. */
export const OWNERS_POLICY =
	'{\n  "schema": 1,\n  "settings": {\n    "hotFileOwners": { "a/**": { "owner": "x" } }\n  }\n}\n'

/** config.yml holding both private lists: `forbiddenWords` on line 2, `consumerNames` on line 5 in the repos entry. */
export const PRIVATE_LISTS_PERSONAL =
	'schema: 1\nforbiddenWords: [qzvalueword]\nrepos:\n  github.com/example/repo:\n    consumerNames: [qzvalueword]\n'

/** The line of `forbiddenWords` and of `consumerNames` in `PRIVATE_LISTS_PERSONAL`. */
export const FORBIDDEN_WORDS_LINE = 2
export const CONSUMER_NAMES_LINE = 5
