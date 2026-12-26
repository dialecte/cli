/** The `session/update` kinds of a tool use: a message the agent says after one is a new message. */
export const TOOL_UPDATE_KINDS: readonly string[] = ['tool_call', 'tool_call_update']

/** How many characters of a prompt's last message are kept: its last ones, where the verdict line is. */
export const TRANSCRIPT_TEXT_LIMIT = 4_000
