import { REFUSED_LABEL } from '../src/lib/tdd/tdd.constants.ts'
import { RETIRE_FILE } from './retire-lot.constants.ts'

/** The base's own case C: its title on the base, a body that passes on the buggy production. */
export const BASE_C_TITLE = 'minus one plus two → one'
export const BASE_C_CALL = `\tit('${BASE_C_TITLE}', () => { expect(add(2, 1)).toBe(3) })`
/** The lot's edit of C: the same title, a body the buggy production fails (the red). */
export const LOT_C_CALL = `\tit('${BASE_C_TITLE}', () => { expect(add(-1, 2)).toBe(1) })`
export const C_LABEL = `${RETIRE_FILE}::add > ${BASE_C_TITLE}`

/** A4's call under a new title (its body kept): the rename a `lot moved` entry names. */
export const A4_RENAMED_TITLE = 'minus one plus two → renamed'
export const A4_RENAMED_CALL = `\tit('${A4_RENAMED_TITLE}', () => { expect(add(-1, 2)).toBe(1) })`
export const A4_RENAMED_LABEL = `${RETIRE_FILE}::add > ${A4_RENAMED_TITLE}`
export const MOVED_REASON = 'the case was renamed, its body kept'
export const MOVED_AT = new Date('2026-11-24T09:35:00.000Z')
export const RENAMED_RED_AT = new Date('2026-11-24T09:40:00.000Z')
export const RENAMED_GREEN_AT = new Date('2026-11-24T09:50:00.000Z')

/** A4's call written `.skip`. */
export const A4_SKIPPED_CALL =
	"\tit.skip('minus one plus two → one', () => { expect(add(-1, 2)).toBe(1) })"

/** The reason of a lane's `lot gone <file>`. */
export const GONE_FILE_REASON = 'the case was dropped from its file'

/** The prefix of an output line that is a refusal, and of the gate's first failing line. */
export const REFUSED_PREFIX = `${REFUSED_LABEL}  `
export const TDD_FAIL_PREFIX = 'FAIL  tdd'

/** When `tdd red` freezes F after C is deleted from it. */
export const C_DROPPED_AT = new Date('2026-11-24T09:55:00.000Z')

/** When `tdd red` freezes F after A4 is dropped again (after `A4_AGAIN_RED_AT`). */
export const A4_DROPPED_AT = new Date('2026-11-24T10:15:00.000Z')

/** A4 as the books name it in `tdd status --json`: the file, the title as the runner names it, no project. */
export const A4_CASE = { file: RETIRE_FILE, name: 'add > minus one plus two → one', project: '' }

/** A test helper added outside `tdd red`: test code the change reads, never frozen. */
export const OUTSIDE_HELPER_FILE = 'test/outside-helper.ts'
export const OUTSIDE_HELPER_TEXT = 'export const outside = 1\n'

/** The status of a case whose file was edited after its red. */
export const EDITED_AFTER_RED = 'test edited after red'
