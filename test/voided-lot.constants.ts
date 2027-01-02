/** The texts, forms and times of the lot whose case `lot voided` voids. The stranded lot's files and labels are reused. */
import { A4_LABEL, RETIRE_FILE } from './retire-lot.constants.ts'

/** A4 revised in place: the same title with a body that passes on the buggy production, the lot base's. */
export const A4_REVISED_PASSING_CALL =
	"\tit('minus one plus two → one', () => { expect(add(-1, 2)).toBeGreaterThan(0) })"

/** The reason the lane gives to revise A4. */
export const VOIDED_REVISION_REASON = 'the expected value was too strict'

/** After A4's red: the test-writer station, its `lot revised`, and the `tdd red` that refuses the revised case. */
export const VOIDED_STATION_AT = new Date('2026-11-24T09:34:00.000Z')
export const VOIDED_REVISED_AT = new Date('2026-11-24T09:36:00.000Z')
export const VOIDED_REFUSED_AT = new Date('2026-11-24T09:40:00.000Z')

/** The label A4 is read as, and the case it names. */
export const A4_CASE = {
	file: RETIRE_FILE,
	name: A4_LABEL.slice(`${RETIRE_FILE}::`.length),
	project: '',
}

/** After the void: `lot accept`, the `tdd red` that judges the case again, the runs after it. */
export const VOIDED_ACCEPT_AT = new Date('2026-11-24T10:10:00.000Z')
export const VOIDED_RED_AGAIN_AT = new Date('2026-11-24T10:05:00.000Z')
export const VOIDED_ACCEPTED_AT = new Date('2026-11-24T10:15:00.000Z')
export const VOIDED_GREEN_AT = new Date('2026-11-24T10:20:00.000Z')

/** The reason the accept gives. */
export const VOIDED_ACCEPT_REASON = 'the case is a guard: the lot base does it already'

/** A4 moved twice (B, C), its describe renamed and its call unchanged, and the reason the move is declared with. */
export const MOVED_B_DESCRIBE = 'sums'
export const MOVED_C_DESCRIBE = 'totals'
const A4_TITLE = A4_LABEL.slice(A4_LABEL.lastIndexOf(' > ') + ' > '.length)
export const MOVED_B_LABEL = `${RETIRE_FILE}::${MOVED_B_DESCRIBE} > ${A4_TITLE}`
export const MOVED_C_LABEL = `${RETIRE_FILE}::${MOVED_C_DESCRIBE} > ${A4_TITLE}`
export const MOVED_ENTRY_REASON = 'the describe was renamed'

/** The times of the moved lot's runs, after A4's red at `A4_RED_AT`. */
export const MOVED_B_RED_AT = new Date('2026-11-24T09:40:00.000Z')
export const MOVED_B_AGAIN_AT = new Date('2026-11-24T10:05:00.000Z')
export const MOVED_B_OWN_RED_AT = new Date('2026-11-24T10:10:00.000Z')
export const MOVED_C_RED_AT = new Date('2026-11-24T10:20:00.000Z')
export const MOVED_GREEN_AT = new Date('2026-11-24T10:30:00.000Z')
export const MOVED_GONE_AT = new Date('2026-11-24T10:40:00.000Z')
export const MOVED_LAST_GREEN_AT = new Date('2026-11-24T10:50:00.000Z')

/** The name of the retirements file a start with `--from` copies beside the source's ledger. */
export const CARRY_RETIREMENTS_COPY = 'retirements.jsonl'

/** The brief of the lot rebuilt from the voided one, and why that one is stopped. */
export const AGAIN_BRANCH = 'feat/again'
export const AGAIN_FEATURE = 'again'
export const STOP_REASON = 'the lot is rebuilt'

/** The source's green of A4, before any void; then the rebuild's start, its red, its void and its second red. */
export const SOURCE_GREEN_AT = new Date('2026-11-24T09:35:00.000Z')
export const AGAIN_START_AT = new Date('2026-11-24T10:10:00.000Z')
export const AGAIN_RED_AT = new Date('2026-11-24T10:15:00.000Z')
export const AGAIN_VOID_AT = new Date('2026-11-24T10:20:00.000Z')
export const AGAIN_SECOND_RED_AT = new Date('2026-11-24T10:25:00.000Z')

/** A package of the repository that is not the lot's root. */
export const OTHER_PACKAGE = 'packages/b'

/**
 * The package `OTHER_PACKAGE` a source lot adds below the repository root: its manifest, its production (wrong for a
 * negative left operand, then right) and a test file of two cases at a path the root's package does not use.
 */
export const B_MANIFEST = `${JSON.stringify({
	name: 'b',
	type: 'module',
	devDependencies: { vitest: '^4.1.8' },
	dialecte: {
		gate: { full: [{ name: 'check', run: 'true' }], hook: [{ name: 'check', run: 'true' }] },
	},
})}\n`
export const B_PRODUCTION = 'src/sum/sum.ts'
export const B_FILE = 'src/sum/sum.test.ts'
export const B_BUGGY =
	'export function sum(left: number, right: number): number {\n\treturn Math.abs(left) + right\n}\n'
export const B_FIXED =
	'export function sum(left: number, right: number): number {\n\treturn left + right\n}\n'
export const B_TEST = [
	"import { sum } from './sum.ts'",
	"import { describe, expect, it } from 'vitest'",
	"describe('sum', () => {",
	"\tit('minus one plus two → one', () => { expect(sum(-1, 2)).toBe(1) })",
	"\tit('minus two plus five → three', () => { expect(sum(-2, 5)).toBe(3) })",
	'})',
	'',
].join('\n')
export const B_RETIRED_LABEL = `${B_FILE}::sum > minus one plus two → one`
export const B_KEPT_LABEL = `${B_FILE}::sum > minus two plus five → three`

/** The source's red and green in `OTHER_PACKAGE`. */
export const B_RED_AT = new Date('2026-11-24T09:40:00.000Z')
export const B_GREEN_AT = new Date('2026-11-24T09:45:00.000Z')
