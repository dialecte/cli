/** How many changed names one detail shows; the rest are counted. */
export const SHOWN_CHANGE_LIMIT = 10

export const CHANGE_DETAIL =
	'changed during the run: {names}; nothing was undone, look before the next git or npm command'

/** The detail of a run whose second reading is refused: that refusal's line comes first. */
export const UNREAD_DETAIL = '{line}; look before the next git or npm command'

export const MORE_CHANGES = ' and {count} more'

export const CHANGE_LINE = 'runner: {detail}'
