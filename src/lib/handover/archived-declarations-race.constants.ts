/** The lot file of the package, and its archives in a hand-over folder. */
export const LOT_FILE_PATH = 'packages/ui/.dialecte/lot.json'
export const PACKAGE_ARCHIVE = 'lots/packages/ui/lot.json'
export const PACKAGE_LANDED_ARCHIVE = 'lots/packages/ui/lot.landed.json'

/** What the lot file holds when the move archives it, and what an accept writes into it right after. */
export const ARCHIVED_BYTES =
	'{\n\t"accept": [{ "case": "a.test.ts::a", "reason": "pins it" }]\n}\n'
export const LATE_BYTES =
	'{\n\t"accept": [{ "case": "a.test.ts::a", "reason": "pins it" }, { "case": "b.test.ts::b", "reason": "a person signed" }]\n}\n'

/** How long the child holds the record lock: past the archive write, which takes no lock. */
export const RACE_HOLD_MS = 3_500
