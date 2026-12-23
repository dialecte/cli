/** The fixture of an open lot holding a red under a cut name: one test file whose case is reported under its short title, then in full. */
export const OPEN_LOT_TEST_FILE = 'src/dataflow/twice.test.ts'
export const OPEN_LOT_PRODUCTION = 'src/dataflow/twice.ts'

/** The production first a stub (every case of the file red), then done. */
export const OPEN_LOT_STUB =
	"export function twice(value: number): number {\n\tthrow new Error('not implemented: twice')\n}\n"
export const OPEN_LOT_DONE =
	'export function twice(value: number): number {\n\treturn 2 * value\n}\n'

/** The environment variable the test file takes its case's title from. */
export const OPEN_LOT_TITLE_VARIABLE = 'OPEN_LOT_CASE_TITLE'

/** The case's title as the red recorded it (the cut name), and as it is reported afterwards (the whole name). */
export const OPEN_LOT_CUT_TITLE = 'two twice → four, the title…'
export const OPEN_LOT_WHOLE_TITLE = 'two twice → four, the title written out in full'

export const OPEN_LOT_CUT_CASE = `${OPEN_LOT_TEST_FILE}::twice > ${OPEN_LOT_CUT_TITLE}`
export const OPEN_LOT_WHOLE_CASE = `${OPEN_LOT_TEST_FILE}::twice > ${OPEN_LOT_WHOLE_TITLE}`

export const OPEN_LOT_REASON = 'the title was cut when its red was recorded'

export const OPEN_LOT_RED_AT = new Date('2026-11-24T10:00:00.000Z')
export const OPEN_LOT_MOVED_AT = new Date('2026-11-24T10:05:00.000Z')
export const OPEN_LOT_WHOLE_RED_AT = new Date('2026-11-24T10:03:00.000Z')
export const OPEN_LOT_LATER_AT = new Date('2026-11-24T10:10:00.000Z')
