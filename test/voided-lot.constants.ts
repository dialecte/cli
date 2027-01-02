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
