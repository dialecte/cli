/** The tool the Claude profile always removes: plan mode would leave the ask mode. */
export const CLAUDE_PLAN_MODE_TOOL = 'EnterPlanMode'

/** The tool that loads a skill. */
export const CLAUDE_SKILL_TOOL = 'Skill'

/** The shell tool. */
export const CLAUDE_SHELL_TOOL = 'Bash'

/**
 * How the result text of a shell command that exited with a failing code starts. A denial, or a command that could not
 * start, names no code. The words are the adapter's: check them when its pinned version changes.
 */
export const CLAUDE_EXIT_CODE_PATTERN = /^Exit code \d+(\n|$)/

/** The `_meta` key the Claude adapter reads its options under. */
export const CLAUDE_META_KEY = 'claudeCode'

/**
 * Settings the Claude profile always hands over: every shell command the model calls is asked for,
 * read-only ones too; a command written inside a user, project or plugin skill is set not to run;
 * the agent neither reads nor writes a memory of its own, which it would save with no request.
 */
export const CLAUDE_ASKING_SETTINGS = {
	permissions: { ask: [CLAUDE_SHELL_TOOL] },
	disableSkillShellExecution: true,
	autoMemoryEnabled: false,
} as const
