/** The tool the Claude profile always removes: plan mode would leave the ask mode. */
export const CLAUDE_PLAN_MODE_TOOL = 'EnterPlanMode'

/** The `_meta` key the Claude adapter reads its options under. */
export const CLAUDE_META_KEY = 'claudeCode'

/**
 * Settings the Claude profile always hands over: every shell command the model calls is asked for,
 * read-only ones too; a command written inside a user, project or plugin skill is set not to run.
 */
export const CLAUDE_ASKING_SETTINGS = {
	permissions: { ask: ['Bash'] },
	disableSkillShellExecution: true,
} as const
