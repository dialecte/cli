/** The package, case, calls and texts the revised-accept rows build their lot from. */
import type { TestCaseId } from '../src/lib/tdd/tdd.types.ts'

export const RETIRED_FILE = 'src/add.test.ts'
export const RETIRED_CASE: TestCaseId = {
	file: RETIRED_FILE,
	name: 'add > one plus two → three',
	project: '',
}
export const RETIRED_LABEL = `${RETIRED_FILE}::add > one plus two → three`

/** The production of the lot base and of the worktree: every call below but the failing one passes on it. */
export const RETIRED_PRODUCTION =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'

/** The package's gate is one passing step; the tdd step is added by the gate itself. */
export const RETIRED_GATE_CONFIG = { gate: { fast: [{ name: 'check', run: 'true' }] } }

/** The assertion of the case as accepted, edited to another passing one, and edited to a failing one. */
export const ORIGINAL_ASSERTION = 'expect(add(1, 2)).toBe(3)'
export const PASSING_EDIT_ASSERTION = 'expect(add(1, 2)).toBeGreaterThan(0)'
export const FAILING_EDIT_ASSERTION = 'expect(add(1, 2)).toBe(4)'

export const RETIRED_ACCEPT_REASON = 'the base sums right already'
/** The reason the lot file holds for the accept: the lane's reason after the words the verb puts before it. */
export const RETIRED_STORED_REASON = `existing behaviour (passes on the lot base): ${RETIRED_ACCEPT_REASON}`
export const RETIRED_REVISION_REASON = 'the review asked for another assertion'
export const RETIRED_NOW = new Date('2026-12-25T12:00:00.000Z')

/** What an accept of a revised case, not backed any more, reads as: its `unverified` text. */
export const RETIRED_REVISED_WHY = 'retired: revised'
