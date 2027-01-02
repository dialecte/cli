/**
 * The cycle fixture of design RDB-1a: a helper that holds the expected total, a test that reads it, a production
 * `sum` that is wrong on the base. The three phases are the test-writer's red, the implementer's production and the
 * test-writer's corrected helper.
 */
import type { RedBFile } from './red-b-lot.types.ts'

export const SUM_FILE = 'src/sum.ts'
export const SUM_TEST_FILE = 'src/sum.test.ts'
export const HELPER_FILE = 'test/sum-expect.ts'

/** The base's production: wrong. */
export const SUM_WRONG = 'export function sum(a: number, b: number): number {\n\treturn a - b\n}\n'
/** The implementer's production. */
export const SUM_RIGHT = 'export function sum(a: number, b: number): number {\n\treturn a + b\n}\n'
/** A base production that is a stub. */
export const SUM_STUB =
	"export function sum(a: number, b: number): number {\n\tthrow new Error('not implemented: sum')\n}\n"

/** The helper the test-writer writes (wrong total), and the corrected one of phase 3. */
export const HELPER_TOTAL_FOUR = 'export function expectedTotal(): number {\n\treturn 4\n}\n'
export const HELPER_TOTAL_THREE = 'export function expectedTotal(): number {\n\treturn 3\n}\n'

export const SUM_CASE_TITLE = 'adds two numbers'
export const SUM_CASE_EXPECTATION = 'expect(sum(1, 2)).toBe(expectedTotal())'
export const SUM_CASE_ID = `${SUM_TEST_FILE}::sum > ${SUM_CASE_TITLE}`

/** The default test file: the cycle's one case. */
export const DEFAULT_RED_B_FILES: RedBFile[] = [
	{ file: SUM_TEST_FILE, cases: [{ title: SUM_CASE_TITLE }] },
]

/** The lot's gate config: a fast gate that does nothing, so the package is a lot. */
export const RED_B_GATE_CONFIG = { gate: { fast: [{ name: 'check', run: 'true' }] } }

/** The reason the lot's revisions carry. */
export const HELPER_REVISION_REASON = 'the helper held the wrong total'

/** The tail vitest adds to a `toBe` failure's first line. */
export const OBJECT_IS_SUFFIX = ' // Object.is equality'
export const RED_ON_BASE_TAIL = '  flags: red on base'

/** What the base's wrong `sum(1, 2)` gives, against the corrected helper's total. */
export const BASE_ASSERTION = `assertion: expected -1 to be 3${OBJECT_IS_SUFFIX}`

/** The design's texts, as the lines print them (the pins of the texts; `{...}` filled by the line builders). */
export const TEST_CODE_CHANGED_PIN =
	'test code changed since its red and it passes ({files}): in a test-writer station (lot station {lot} start test-writer --step <n>): lot revised {quoted} <reason> (or one of those files, or the test file), then tdd red judges it on the lot base'
export const CANNOT_JUDGE_ROUTE_PIN =
	'the base cannot run it: in a test-writer station (lot station {lot} start test-writer --step <n>): lot revised {quoted} <reason>, then tdd red records it revised'
export const COVERED_RUN_LINE_PIN =
	'base run: {count} covered case(s) refused together ({reason}); run them by file: {commands}'
export const PASSES_ON_BASE_PIN =
	'passes on the base too: the revision proves nothing, and its red receipt rules out an accept; prove it red: in a test-writer station edit the test so it fails on the unchanged production (lot revised), then tdd red; when the case is a guard by nature, a person voids its red: lot voided <case> <reason>'
export const RAN_GREEN_PIN = 'it ran green: this test proves nothing yet'
export const LACKS_INPUT_PIN = 'the base copy lacks a git-ignored input, not a proof'
export const UNVERIFIED_NOTE_PIN = 'revised without its test station: '
export const TIMED_OUT_PIN =
	'a case of this run did not end within {bound} on the base: bound the test itself (an assertion with a limit), then run tdd red again'
/** The bound the mocked runs time out at. */
export const MOCKED_BOUND = '2s'
export const NOTHING_FROZEN_SUMMARY =
	'tdd red: 0 red, 0 unchanged, 0 kept, 0 accepted, 0 revised, {refused} refused; nothing frozen'
/** The line printed under a case the base cannot run because the lot adds a name it reads (D5). */
export const LOT_SYMBOL_EVIDENCE_HEAD = '  cannot run at base: '
export const LOT_SYMBOL_EVIDENCE_PIN = `${LOT_SYMBOL_EVIDENCE_HEAD}{file} reads {names} of {target}, which the lot adds`
