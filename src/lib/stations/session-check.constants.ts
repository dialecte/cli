import { INSTALLED_CLI_BIN_PATH } from '../gate/gate-config.constants.ts'

/** What the print lines and the `AGENTS.md` sentence name: the project's own bin, no shell around it. */
export const SESSION_CHECK_RUN = `${INSTALLED_CLI_BIN_PATH} doctor --brief`

/** What a session start prints when the project has no runnable cli (it sits inside the shell's double quotes: no `"`, `$`, backquote, backslash or `!`). */
export const SESSION_CHECK_MISSING_LINE = `dialecte doctor --brief: no runnable @dialecte/cli in this project (${INSTALLED_CLI_BIN_PATH}): npm install --save-dev @dialecte/cli`

/**
 * The Claude Code hook `skills sync` adds: its stdout is added to the session's context when it is not empty.
 * It runs only the project's own bin, from the project root: never npx, never a PATH lookup, never a parent folder.
 */
export const SESSION_CHECK_COMMAND = `cd "\${CLAUDE_PROJECT_DIR:-.}" && if [ -x ./${INSTALLED_CLI_BIN_PATH} ]; then ./${SESSION_CHECK_RUN}; else echo "${SESSION_CHECK_MISSING_LINE}"; fi`

/** Where Claude Code reads the project's shared settings. */
export const CLAUDE_SETTINGS_FILE = '.claude/settings.json'

/** The sources a hook runs for: a session that starts or resumes, not every clear or compaction. */
export const SESSION_CHECK_MATCHER = 'startup|resume'

/** Seconds: a session start must never wait on it. */
export const SESSION_CHECK_TIMEOUT = 30

/** What a settings file sync creates starts as. */
export const NEW_SETTINGS_FILE = '{}\n'

/** The matcher group inserted under `hooks.SessionStart`. */
export const SESSION_CHECK_GROUP = {
	matcher: SESSION_CHECK_MATCHER,
	hooks: [{ type: 'command', command: SESSION_CHECK_COMMAND, timeout: SESSION_CHECK_TIMEOUT }],
}

/** The commands older releases wrote (through npx, with or without `--no-install`): found, replaced, never doubled. */
export const SESSION_CHECK_OLDER_COMMANDS: readonly string[] = [
	'npx --no-install @dialecte/cli doctor --brief',
	'npx @dialecte/cli doctor --brief',
]

/** What a sync prints about the hook it replaced, could not replace, or found written by the user with npx. */
export const SESSION_CHECK_UPDATED_LINE = `✅ ${CLAUDE_SETTINGS_FILE}: session-start check updated (${SESSION_CHECK_RUN})`
export const SESSION_CHECK_NOT_UPDATED_LINE = `⚠️  ${CLAUDE_SETTINGS_FILE} was edited: the older session-start check could not be replaced cleanly, left as it is - remove its hook by hand, then run skills sync again`
export const SESSION_CHECK_KEPT_OLDER_LINE = `⚠️  ${CLAUDE_SETTINGS_FILE}: a SessionStart hook you wrote runs npx, which may start a cached or parent-folder cli: remove it, then run skills sync again`

/** More handlers than this in one file is not ours: the cut loop stops. */
export const MAX_CUTS = 50
