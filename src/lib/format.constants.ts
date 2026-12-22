/** The package's oxfmt config, from its root: what the formatter is handed when the package has one. */
export const FORMAT_CONFIG_FILE = '.oxfmtrc.json'

/** The most files a failing oxfmt's warning names; the others are counted (`and <n> more`). */
export const FAILED_FILES_NAMED = 10

/** Before the warnings `formatFiles` prints. */
export const WARNING_INDENT = '  '

/** Before each file and each line of oxfmt's own under a failure warning. */
export const FAILURE_DETAIL_INDENT = '    '

/** After the exit status in the warning of an oxfmt that ran and failed. */
export const EXITED_WARNING_END = '— emitted files may be unformatted'

/** After the error message in the warning of an oxfmt that could not start. */
export const NOT_STARTED_WARNING_END = '— emitted files left unformatted'

/** How many first bytes of a formatter given by path are read to tell a node script by its shebang. */
export const FIRST_LINE_BYTES = 128

/** A node shebang (`#!/usr/bin/env node`, `#!/usr/bin/node …`): such a formatter is run by the running node. */
export const NODE_SHEBANG = /^#!(?:.*[\s/])?node(?:\s|$)/
