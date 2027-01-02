/** `dialecte lot land`: its refusals; `{lot}` the id given. */
export const LOT_LAND_LINES = {
	draftGone: 'lot land: --draft is gone: lot land always drafts now; queue with lot approve',
	noWorktree:
		'lot land: {lot} has no worktree to land (a simulated lot, or its identity unreadable)',
	noBase: 'lot land: {reason}, nothing pushed',
	damaged: 'lot land: {lot} is damaged: dialecte lot status {lot} says how',
	notLandable: 'lot land: {lot} is {state}: only a working or ready lot lands, nothing pushed',
	stacked:
		'lot land: {lot} was cut from {from} ({commit}), which {base} does not hold: a lot on another lands as a stack, started with lot start --on <parent lot>, nothing pushed',
	localBaseOnly:
		'lot land: {lot} was cut from {commit}, which the local {base} holds and origin/{base} does not: push {base} first, or start the lot again from origin/{base}, nothing pushed',
} as const
