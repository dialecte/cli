/** The files, hashes and times of the synthetic ledgers `outdatingFreezeOf` is tested on (design RDB-1a D4, row 2.1). */
import type { TestCaseId } from '../src/lib/tdd/tdd.types.ts'

/** The package root: its files are judged test file or helper by their names alone (no file of it is read). */
export const LEDGER_ROOT = '/package'

export const CASE_FILE = 'src/sum.test.ts'
export const CASE_NAME = 'sum > adds two numbers'
export const HELPER = 'test/sum-expect.ts'
export const OTHER_HELPER = 'test/other.ts'

/** The case's test file hash at every freeze, and the helper's first and second hash. */
export const FILE_HASH = 'file-hash-1'
export const FILE_HASH_EDITED = 'file-hash-2'
export const HELPER_HASH = 'helper-hash-1'
export const HELPER_HASH_EDITED = 'helper-hash-2'

export const CASE_HASH = 'case-hash-1'
export const OTHER_CASE_HASH = 'case-hash-0'

/** The times, oldest first: the red, a green after it, the cut of a retirement, a second red, then the later runs. */
export const T1 = '2026-12-01T10:00:00.000Z'
export const T1_GREEN = '2026-12-01T10:05:00.000Z'
export const T1_CUT = '2026-12-01T10:06:00.000Z'
export const T1_SECOND_RED = '2026-12-01T10:07:00.000Z'
export const T2 = '2026-12-02T10:00:00.000Z'
export const T3 = '2026-12-03T10:00:00.000Z'

export const TEST_CASE: TestCaseId = { file: CASE_FILE, name: CASE_NAME, project: '' }
