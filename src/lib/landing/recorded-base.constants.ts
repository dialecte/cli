/** The refs an older record may name and be believed: a base branch, local or as origin holds it. */
export const OLDER_RECORD_BASE_REFS: Readonly<Record<string, string>> = {
	main: 'main',
	master: 'master',
	'origin/main': 'main',
	'origin/master': 'master',
}

/** Why a lot's record names no branch to land on, and the way out. */
export const RECORDED_BASE_REFUSALS = {
	unnamed:
		'lot base unread: the record of {lot} names no branch to land on (it was started at {ref}): stop it (dialecte lot stop {lot} --reason "<why>"), start it again with a brief that names a new branch (dialecte lot start <brief.json> --from {lot}), and bring its commits over by hand',
	unread: 'lot base unread: the records of {lot} do not read ({reason}): repair them by hand',
} as const

/** Why a stack that leads back to one of its own lots is damaged. */
export const STACK_CYCLE_DAMAGE = 'stack.json names a lot already on the stack'
