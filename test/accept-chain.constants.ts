/** The cases, calls and moves the accept-carry rows build their lot file and store from. */
import type { DeclaredCaseEntry, LotMovedEntry, TestCaseId } from '../src/lib/tdd/tdd.types.ts'

export const CASE_A: TestCaseId = { file: 'src/a.test.ts', name: 'D > one', project: '' }
export const CASE_B: TestCaseId = { file: 'src/b.test.ts', name: 'D > two', project: '' }
export const CASE_C: TestCaseId = { file: 'src/c.test.ts', name: 'D > three', project: '' }
export const LABEL_A = 'src/a.test.ts::D > one'
export const LABEL_B = 'src/b.test.ts::D > two'
export const LABEL_C = 'src/c.test.ts::D > three'

/** The test call of C as moved (A's call under C's name) and as edited after the move. */
export const BODY_C = "it('three', () => { expect(1 + 1).toBe(2) })"
export const BODY_C_EDITED = "it('three', () => { expect(1 + 2).toBe(3) })"

export const MOVE_A_TO_C: LotMovedEntry = { from: LABEL_A, to: LABEL_C, reason: 'moved' }
export const MOVE_A_TO_B: LotMovedEntry = { from: LABEL_A, to: LABEL_B, reason: 'moved' }
export const MOVE_B_TO_C: LotMovedEntry = { from: LABEL_B, to: LABEL_C, reason: 'moved again' }

export const CARRY_REASON = 'the case is proven by hand'

/** A's accept as `readAcceptances` returns it for C once A has left the change: verified, under C's label, carried from A. */
export const CARRIED_ENTRY: DeclaredCaseEntry = {
	case: LABEL_C,
	reason: CARRY_REASON,
	evidence: 'person person-a',
	carriedFrom: LABEL_A,
}
export const OWN_REASON = 'the target is accepted on its own'

/** A, in C's own file (a move within one file): the case and its label, and the move from it to C. */
export const CASE_A_IN_C_FILE: TestCaseId = { file: CASE_C.file, name: 'D > one', project: '' }
export const LABEL_A_IN_C_FILE = 'src/c.test.ts::D > one'
export const MOVE_A_IN_C_FILE_TO_C: LotMovedEntry = {
	from: LABEL_A_IN_C_FILE,
	to: LABEL_C,
	reason: 'moved',
}
