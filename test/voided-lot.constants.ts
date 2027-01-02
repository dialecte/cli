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
