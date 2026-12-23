import type { WritableConfigFile } from './config.types.ts'

/** The first line of a config file the writer creates, per file (33CF 3.1 and 3.2). */
export const CONFIG_FILE_HEADERS: Readonly<Record<WritableConfigFile, string>> = {
	personal: '# Dialecte personal settings - this machine, never committed',
	local: '# Dialecte personal settings for this repository - never committed',
}

/** The separator of a key path (`gate.fast`). */
export const CONFIG_PATH_SEPARATOR = '.'

/** A Windows line ending, kept by the writer when the file holds one (D23). */
export const CRLF = '\r\n'

/** The line ending the writer works with, and writes in a new file. */
export const LF = '\n'

/** How the writer prints a document: flow lists as written (`[check, test]`), no line folded. */
export const YAML_WRITE_OPTIONS = { flowCollectionPadding: false, lineWidth: 0 } as const

/** The indent of a file holding no nested block mapping, and of a new file. */
export const DEFAULT_INDENT = 2

/** The mode of a file the writer creates: its owner only. */
export const NEW_FILE_MODE = 0o600

/** The permission bits of a file mode, copied from the file a write replaces. */
export const FILE_MODE_MASK = 0o777

/** The random bytes (as hex) in the name of the writer's temporary file. */
export const TEMP_FILE_RANDOM_BYTES = 4

/** The end of the writer's temporary file name. */
export const TEMP_FILE_SUFFIX = '.tmp'

/** The finding of the local file when it is a symbolic link: the writer refuses it up front, and the write itself never follows a link at the local path (the rename replaces it), so a swap after the checks cannot redirect the write. */
export const LOCAL_LINK_PROBLEM = 'is a symbolic link, so nothing can be written there'

/** The finding of a settings file that is a symbolic link to nothing: the write would create its target. */
export const DANGLING_LINK_PROBLEM =
	'is a symbolic link to nothing, so nothing can be written there'
