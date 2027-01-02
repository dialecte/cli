/** The words of `orchestrate turn-input`'s refusals, and how many commits it lists. */
export const TURN_INPUT_REFUSALS = {
	file: '--{option} {path}: {why}',
	unreadable: 'it cannot be read',
	empty: 'it is empty',
	notText: 'it is not a text file',
	noRepository: '{repository} is not a git repository',
} as const

export const TURN_INPUT_COMMIT_COUNT = 10
