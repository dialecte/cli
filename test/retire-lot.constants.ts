/** The production, the test file and the cases of the stranded lot the retirement rows start from. */
export const RETIRE_FILE = 'src/dataflow/add.test.ts'
export const RETIRE_PRODUCTION = 'src/dataflow/add.ts'

/** Wrong for a negative left operand: the production the first case is red on. */
export const RETIRE_BUGGY =
	'export function add(left: number, right: number): number {\n\treturn Math.abs(left) + right\n}\n'

/** Right for every operand: the production A4 passes on. */
export const RETIRE_FIXED =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'

/** The base's one case, proven on the base. */
export const SUM_CALL = "\tit('one plus two → three', () => { expect(add(1, 2)).toBe(3) })"

/** A4: the first form of the negative case, red on the buggy production. */
export const A4_CALL = "\tit('minus one plus two → one', () => { expect(add(-1, 2)).toBe(1) })"

/** A4b: the case renamed with a body that passes on the base, accepted. */
export const A4B_CALL =
	"\tit('minus one plus two → positive', () => { expect(add(-1, 2)).toBeGreaterThan(0) })"

/** A4 put back under its old name with another body: red again. */
export const A4_AGAIN_CALL =
	"\tit('minus one plus two → one', () => { expect(add(-1, 2)).toEqual(1) })"

/** The labels the retirement rows name (`caseLabel`: the file, `::`, the describe and test names). */
export const SUM_LABEL = `${RETIRE_FILE}::add > one plus two → three`
export const A4_LABEL = `${RETIRE_FILE}::add > minus one plus two → one`
export const A4B_LABEL = `${RETIRE_FILE}::add > minus one plus two → positive`
export const MISTYPED_LABEL = `${RETIRE_FILE}::add > minus one plus two → onee`

/** The reason a person gives, the reason the lane gives to accept A4b, and the signer. */
export const RETIRE_REASON = 'the first test form was wrong; the case was renamed'
export const ACCEPT_A4B_REASON = 'the base summed negatives right already'
export const RETIRE_PERSON = 'a-person'

/** The times of the stranded lot's runs, in order: after the lot's start (`CARRY_NOW`), before `TDD_NOW`. */
export const A4_RED_AT = new Date('2026-11-24T09:30:00.000Z')
export const A4B_REFUSED_AT = new Date('2026-11-24T09:40:00.000Z')
export const A4B_ACCEPT_AT = new Date('2026-11-24T09:45:00.000Z')
export const A4B_ACCEPTED_AT = new Date('2026-11-24T09:50:00.000Z')
/** A later receipt of A4 than its red, written by hand (A4's ledger order is not its time order). */
export const A4_LATER_RECEIPT_AT = new Date('2026-11-24T09:35:00.000Z')
export const A4_AGAIN_RED_AT = new Date('2026-11-24T10:10:00.000Z')

/** When a person retires, and when a person retires again. */
export const RETIRE_AT = new Date('2026-11-24T10:00:00.000Z')
export const RETIRE_AGAIN_AT = new Date('2026-11-24T10:30:00.000Z')

/** The projects of a label run by two projects. */
export const FIRST_PROJECT = 'p1'
export const SECOND_PROJECT = 'p2'

/** A ledger text that is no ledger. */
export const BROKEN_LEDGER_TEXT = '{ "version": 3, "entries": ['

/** The form the lot usage line gains: `renderLotUsage` holds it once the verb exists. */
export const RETIRE_USAGE_FRAGMENT = 'lot gone <case> <reason> --by'

/** A third case beside A4 and A4b (a chain's last case), and the reason a move is declared with. */
export const THIRD_CALL =
	"\tit('minus two plus one → minus one', () => { expect(add(-2, 1)).toBe(-1) })"
export const THIRD_LABEL = `${RETIRE_FILE}::add > minus two plus one → minus one`
export const MOVE_REASON = 'the test-rule split'

/** An accepted case split into its own file, then moved to another file (its file deleted): the files and labels. */
export const SPLIT_FROM_FILE = 'src/dataflow/add-one.test.ts'
export const SPLIT_TO_FILE = 'src/dataflow/add-two.test.ts'
export const SPLIT_FROM_LABEL = `${SPLIT_FROM_FILE}::add > minus one plus two → positive`
/** C sits under another describe title, so its name differs from A's. */
export const SPLIT_TO_TITLE = 'sum'
export const SPLIT_TO_LABEL = `${SPLIT_TO_FILE}::${SPLIT_TO_TITLE} > minus one plus two → positive`
/** A line C's file holds besides the case: its bytes differ from A's file. */
export const SPLIT_TO_COMMENT = '// split from add-one.test.ts'
/** C's call edited: A's accept, signed at A's call, does not verify for it; it passes on the right production and fails on the buggy one. */
export const A4B_EDITED_CALL =
	"\tit('minus one plus two → positive', () => { expect(add(-1, 2)).toBe(1) })"
