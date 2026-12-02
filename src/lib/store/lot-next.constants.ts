/**
 * The next commands of a lot ready through its change request once it landed (its landed view): `{name}` the lot's
 * full name, `{failing}` the names of the failing checks; landing again is `NEXT_COMMANDS.land`.
 */
export const LANDED_NEXT_COMMANDS = {
	commit: 'commit through the hook, then dialecte lot land {name}',
	fix: 'fix {failing}, commit through the hook, then dialecte lot land {name}',
	review: 'dialecte lot review {name} --no-open',
	approve: 'dialecte lot approve {name} --by <who>',
} as const

/** How the names of the failing checks are joined in the fix line. */
export const FAILING_NAMES_SEPARATOR = ', '
