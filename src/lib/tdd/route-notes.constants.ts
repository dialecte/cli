/** Why a code helper only accepted or unchanged cases depend on stays unfrozen, and its two ways out: `{helper}`. */
export const ACCEPTED_ONLY_HELPER_ROUTE =
	'only accepted or unchanged cases depend on it, and those freeze data, never a code helper: tdd green and the gate refuse on it until it is frozen; move its code into the test file (or put it back as the base holds it), or in a running test-writer station run dialecte lot revised {helper} "<reason>", then dialecte tdd red with no file named'

/** The note on each such case's line, and the gate's line said once per helper: `{helper}`, `{route}`. */
export const ACCEPTED_ONLY_HELPER_NOTE = 'helper {helper}: {route}'

/** The line after `tdd green`'s changed-helper refusal: green cannot tell which case applies, so it says when. */
export const GREEN_HELPER_ROUTE_POINTER =
	'if only accepted or unchanged cases depend on such a helper, no red freezes it on its own: dialecte tdd status names its route'

/** The line after a passing `tdd green` that named its tests, while the lot waits for a whole one. */
export const NAMED_GREEN_NOTE =
	'tdd green: this run named its tests, so it checks no claim; the lot still waits for a whole run: dialecte tdd green with no file named'

/** The note after a named `tdd red` for the unfrozen helpers counting `revised` entries name, all on one line: `{helpers}`. */
export const NAMED_RED_REVISED_NOTE =
	'tdd red: still unfrozen, so tdd green refuses: {helpers}; dialecte tdd red with no file named runs every changed test file that depends on them'

/** The note after a named `tdd red` for each unfrozen helper no counting `revised` entry names: `{helper}`. */
export const NAMED_RED_UNNAMED_NOTE =
	'tdd red: still unfrozen, so tdd green refuses: {helper}; no counting revised entry names it, so a run that only keeps its cases never freezes it: in a running test-writer station run dialecte lot revised {helper} "<reason>", then dialecte tdd red with no file named'

/** The note on the line of a case refused as written after the code, in a lot: `{personRoute}`. */
export const WRITTEN_AFTER_CODE_PERSON_NOTE =
	'with no red of it in a review round, a person accepts it {personRoute}'

/** Put before the person note of a case written after the code: `{where}` a test-writer station, `{case}`. */
export const WRITTEN_AFTER_CODE_STATION_NOTE =
	'{where} run dialecte lot revised {case} "<reason>", then dialecte tdd red judges it on the lot base; else, '

/** `{where}` by how the lot takes its test-writer station: `{lot}`. */
export const WRITTEN_AFTER_CODE_WHERE = {
	running: 'in this test-writer station',
	start: 'in a test-writer station (dialecte lot station {lot} start test-writer --step <n>)',
	reopen:
		'in a test-writer station (dialecte lot station {lot} start test-writer --step <n> --reopen "<why>")',
} as const

/** Before `{where}` while another station must end first: `{station}`. */
export const STATION_ENDED_FIRST = 'once the {station} station has ended, '

/** Before `{where}` on a lot with open questions: `{answers}` their answer lines, joined by `ANSWERS_SEPARATOR`. */
export const ANSWERS_RECORDED_FIRST = 'once {answers} (run from the main checkout) is recorded, '

export const ANSWERS_SEPARATOR = ', then '
