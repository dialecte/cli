export const LOT_FILE_TEST = 'src/dataflow/add.test.ts'
export const LOT_PRODUCTION = 'src/dataflow/add.ts'
export const LOT_DONE =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
/** Wrong for a negative left operand. */
export const LOT_BUGGY =
	'export function add(left: number, right: number): number {\n\treturn Math.abs(left) + right\n}\n'
export const LOT_SUM_CALL = "\tit('one plus two → three', () => { expect(add(1, 2)).toBe(3) })"
export const LOT_DOUBLE_CALL = "\tit('two plus two → four', () => { expect(add(2, 2)).toBe(4) })"
export const LOT_EDITED_DOUBLE_CALL =
	"\tit('two plus two → four', () => { expect(add(2, 2)).toEqual(4) })"
export const LOT_NEGATIVE_CALL =
	"\tit('minus one plus two → one', () => { expect(add(-1, 2)).toBe(1) })"
export const LOT_EDITED_NEGATIVE_CALL =
	"\tit('minus one plus two → one', () => { expect(add(-1, 2)).toEqual(1) })"
export const LOT_DOUBLE_CASE = `${LOT_FILE_TEST}::add > two plus two → four`
export const LOT_NEGATIVE_CASE = `${LOT_FILE_TEST}::add > minus one plus two → one`
export const LOT_ACCEPT_REASON = 'doubling was already right'
export const LOT_PERSON = 'person-a'
export const LOT_STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
