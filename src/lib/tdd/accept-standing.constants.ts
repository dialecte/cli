/** The verb a lot session or station runs in its own worktree to accept a case (the evidence is the base's). */
export const ACCEPT_LANE_ROUTE = 'dialecte lot accept {case} "<reason>"'

/** The verb a person runs from the main checkout, where the case fails on the base: `{case}` quoted, `{lot}`. */
export const ACCEPT_PERSON_ROUTE =
	'from the main checkout: dialecte lot accept {case} "<reason>" --by <who> --lot {lot}'

/** The notes of an accept that does not count: `{file}`, `{case}`, `{personRoute}`, `{laneRoute}` filled from the routes above. */
export const ACCEPT_STANDING_NOTES = {
	retired: 'accept of {case} retired: revised',
	receiptNotWritten: 'accepted, receipt not written: run dialecte tdd red {file}',
	otherVersionRed:
		'accept of another version of the case: tdd red {file} supplies base evidence when the case passes on the lot base, else a person accepts this version: {personRoute}',
	otherVersion:
		'accept of another version of the case: a red changes nothing, accept this version: {laneRoute}; when that is refused, {personRoute}',
} as const
