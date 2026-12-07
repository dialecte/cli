/** The refusal of a station start or a snapshot while an edit station of the lot is open: names it and its end command. */
export const RUNNING_EDIT_REFUSAL =
	'{verb}: the {station} station of {lot} is open (run {run}, started {at}): end it first: dialecte lot station {lot} end {station} --run {run}'

/** The line after a station end that leaves an edit station of the lot open: names it and its end command. */
export const OPEN_EDIT_AFTER_END =
	'{verb}: the {station} station of {lot} is still open (run {run}, started {at}): end it with dialecte lot station {lot} end {station} --run {run}'

/** The `!` line when the open edit station could not be read after an end was written. */
export const OPEN_EDIT_UNREAD = '! {verb}: the open edit station could not be read: {reason}'
