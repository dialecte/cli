import type { TestCaseId } from '../src/lib/tdd/tdd.types.ts'

/** The one case the evidence and standing rows build their receipts and store lines for. */
export const FILE = 'src/dataflow/add.test.ts'
export const TEST_CASE: TestCaseId = { file: FILE, name: 'add > one plus two → three', project: '' }
export const LABEL = `${FILE}::add > one plus two → three`
export const NOW_HASH = 'a'.repeat(64)
export const OTHER_HASH = 'b'.repeat(64)
export const FILE_HASH = 'c'.repeat(64)
export const EDITED_FILE_HASH = 'd'.repeat(64)
/** A third version of the test file's bytes, neither of the two above. */
export const THIRD_FILE_HASH = '9'.repeat(64)
export const PRODUCTION_HASH = 'e'.repeat(64)
export const RED_AT = '2026-11-20T10:00:00.000Z'
export const ACCEPT_AT = '2026-11-23T10:00:00.000Z'
export const CONFIRMED_AT = '2026-11-24T10:00:00.000Z'
export const ACCEPT_REASON = 'a reason'
export const PERSON = 'person-a'
