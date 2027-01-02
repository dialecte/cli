/** The files, texts and scenarios of the base-rejudge lot. */
import type { RejudgeScenario } from './base-rejudge-lot.types.ts'

export const ADD_FILE = 'src/add.ts'
export const ADD_TEST = 'src/add.test.ts'
export const SUM_TEST = 'src/sum.test.ts'
/** A production file of the lot's branch that no case reads: the base lacks it. */
export const OTHER_FILE = 'src/other.ts'
export const ADDS = `${ADD_TEST}::adds`
export const SUMS = `${SUM_TEST}::sums`
/** The one case of a test file run by the vitest project `unit`. */
export const ADDS_IN_UNIT = `${ADDS} [unit]`

export const ADDING = 'export function add(a: number, b: number) {\n\treturn a + b\n}\n'
export const SUBTRACTING = 'export function add(a: number, b: number) {\n\treturn a - b\n}\n'

/** A test file of one case `adds`: `add(1, 2)` is 3. */
const ADDS_TEST_TEXT = [
	"import { add } from './add.ts'",
	"import { expect, it } from 'vitest'",
	"it('adds', () => {",
	'\texpect(add(1, 2)).toBe(3)',
	'})',
	'',
].join('\n')
/** The same, of one case `sums`. */
const SUMS_TEST_TEXT = [
	"import { add } from './add.ts'",
	"import { expect, it } from 'vitest'",
	"it('sums', () => {",
	'\texpect(add(1, 2)).toBe(3)',
	'})',
	'',
].join('\n')

export const ADD_TEST_FILES = { [ADD_TEST]: ADDS_TEST_TEXT }
export const TWO_TEST_FILES = { ...ADD_TEST_FILES, [SUM_TEST]: SUMS_TEST_TEXT }

/** The lot's test file run by a project `unit` of its own config, which its CI names; the base has no config. */
export const UNIT_PROJECT_FILES = {
	...ADD_TEST_FILES,
	'vitest.config.ts':
		"export default { test: { projects: [{ test: { name: 'unit', include: ['src/**/*.test.ts'] } }] } }\n",
	'.github/workflows/_test.yml': [
		'jobs:',
		'  test:',
		'    runs-on: ubuntu-latest',
		'    steps:',
		'      - run: npx vitest run --project unit',
		'',
	].join('\n'),
}

/** A move of the base that leaves `src/add.ts` alone. */
export const UNRELATED_MOVE = { 'docs/note.md': 'moved\n' }

export const PASSES_ON_LOT_BASE_TEXT = 'it ran green and passes on the lot base: existing behaviour'
export const WRITTEN_AFTER_CODE_TEXT =
	'it ran green and fails on the lot base: written after the code'
export const PASSES_ON_BASE_TOO_TEXT =
	'passes on the base too: the revision proves nothing; prove it red or accept it: lot accept <case> <reason>'

export const RECEIPT_AT = '2026-11-21T10:00:00.000Z'
export const ACCEPT_REASON = 'a reason'
export const RED_AT = '2026-11-22T10:00:00.000Z'

/** A `base`-accepted pass whose base moves so that it fails there. */
export const LOST_PASS: RejudgeScenario = {
	branch: { ...ADD_TEST_FILES, [OTHER_FILE]: 'export const OTHER = 1\n' },
	moved: { [ADD_FILE]: SUBTRACTING },
	verdicts: [{ case: ADDS, reason: PASSES_ON_LOT_BASE_TEXT }],
	accepts: [{ case: ADDS, evidence: 'base' }],
}

/** A revised case accepted on `base` evidence whose base moves so that it fails there. */
export const LOST_REVISED_PASS: RejudgeScenario = {
	...LOST_PASS,
	verdicts: [{ case: ADDS, reason: PASSES_ON_BASE_TOO_TEXT }],
}

/** The same lost pass, its `base` accept line written at an older case hash: it counts for that version alone. */
export const LOST_PASS_OLDER_ACCEPT: RejudgeScenario = {
	...LOST_PASS,
	accepts: [{ case: ADDS, evidence: 'base', atOlderHash: true }],
}

/** When an older engine's healing wrote its accepted receipt. */
export const HEALED_AT = '2026-11-23T10:00:00.000Z'
/** A retirement signed after the accept line was written. */
export const RETIRED_AFTER_ACCEPT_AT = '2026-11-24T10:00:00.000Z'
