import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { WIRING_STEP_ONE, WIRING_STEP_TWO } from '../../../test/wiring-fixtures.constants.ts'
import {
	createWiringWorkspace,
	wiringBriefOf,
	wiringPlanOf,
	wiringRowOf,
	wiringSectionOf,
} from '../../../test/wiring-fixtures.ts'
import { checkBrief } from './brief.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** One refusal expected, on the plan field: the whole words its detail must hold and must not hold. */
type FaultCase = { mentions: string[]; excludes?: string[] }

/** A case as written: the table's rows, the scope, whether the brief has two steps. */
type Spec = {
	/** The design row (SM-1) the case belongs to, then what it shows. */
	name: string
	rows: string[]
	/** The brief's scope entries (also its one lot's paths); the valid brief's own when left out. */
	scope?: string[]
	/** The lot's literal paths, inside the scope; the scope entries when left out (a glob is no lot path). */
	lotPaths?: string[]
	twoSteps?: boolean
	/** Files committed on `main` besides the scratch repository's own. */
	files?: Record<string, string>
	simulated?: boolean
	/** One `wiring` refusal each; none: the plan passes. */
	faults: FaultCase[]
}

/** A case as run: the whole plan and the whole brief. */
type RowsCase = {
	name: string
	plan: string
	brief: Record<string, unknown>
	files?: Record<string, string>
	simulated?: boolean
	/** One `wiring` refusal each; none: the plan passes. */
	faults: FaultCase[]
}

const GOOD = wiringRowOf({ note: 'good row' })
const SUBSCRIBE_FILE = 'src/dataflow/subscribe.ts'
const SUBSCRIBE_TEST = 'src/dataflow/subscribe.test.ts'
const NEW_FILE = 'src/dataflow/created.ts'
const FOLDER = 'src/dataflow/'
const TEST_FILE_TEXT = "import { it } from 'vitest'\nit('x', () => {})\n"
const NONE_REASON = { site: 'none', file: '-', step: '-', bound: '-', oldExport: '-' }

const TWIN_TEXT = 'export function subscribe() {}\n'

/** A row of the valid site again, in a second file, on the step cell given. */
function twinRowOf(step: string): string {
	return wiringRowOf({ file: `\`${NEW_FILE}\``, step, note: 'twin row' })
}

/** A `none` row with the reason given. */
function noneRowOf(note: string): string {
	return wiringRowOf({ ...NONE_REASON, note })
}

/** A row of the site `other`, `step` as written; Bound `-` when the step is `out`. */
function otherRowOf(step: string): string {
	return wiringRowOf({
		site: '`other`',
		step,
		bound: step.endsWith('out') ? '-' : 'row',
		note: 'other row',
	})
}

const SPECS: Spec[] = [
	// 2.1: a step cell naming another brief's feature is skipped
	{
		name: '2.1 other feature, step past the count: skipped',
		rows: [GOOD, otherRowOf('other-feature:3')],
		faults: [],
	},
	{
		name: '2.1 bare step past the count: refused',
		rows: [GOOD, otherRowOf('3')],
		faults: [{ mentions: ['other', '3', '1'] }],
	},
	{
		name: '2.1 own feature, step past the count: refused',
		rows: [GOOD, otherRowOf('dataflow-subscribe:3')],
		faults: [{ mentions: ['other', '3', '1'] }],
	},
	{
		name: '2.1 bare and own-feature step 1, same site in two files: refused',
		rows: [GOOD, twinRowOf('dataflow-subscribe:1')],
		files: { [NEW_FILE]: TWIN_TEXT },
		faults: [{ mentions: ['subscribe', 'twice', '1'] }],
	},
	{
		name: '2.1 bare and other-feature step 1, same site in two files: passes',
		rows: [GOOD, twinRowOf('other-feature:1')],
		files: { [NEW_FILE]: TWIN_TEXT },
		faults: [],
	},
	// 2.2: a step number past the brief's step count
	{
		name: '2.2 step 9 of a brief of two: names site and count',
		rows: [GOOD, otherRowOf('9')],
		twoSteps: true,
		faults: [{ mentions: ['other', '9', '2'] }],
	},
	{
		name: '2.2 the last step is not past the count',
		rows: [GOOD, wiringRowOf({ step: '2', note: 'step two row' })],
		twoSteps: true,
		faults: [],
	},
	// 2.3: a table with no row for this brief
	{
		name: '2.3 header only',
		rows: [],
		faults: [{ mentions: ['none', 'reason'] }],
	},
	{
		name: '2.3 only another feature site row',
		rows: [otherRowOf('other-feature:1')],
		faults: [{ mentions: ['none', 'reason'] }],
	},
	{
		name: '2.3 only another feature rows, site and out',
		rows: [otherRowOf('other-feature:1'), otherRowOf('other-feature:out')],
		faults: [{ mentions: ['none', 'reason'] }],
	},
	{
		name: '2.3 only a bare out row: passes',
		rows: [otherRowOf('out')],
		faults: [],
	},
	{
		name: '2.3 only an out row of this feature: passes',
		rows: [otherRowOf('dataflow-subscribe:out')],
		faults: [],
	},
	// 2.4: none, no production path
	{
		name: '2.4 scope folder cannot be judged: names it',
		rows: [noneRowOf('no production path')],
		scope: [FOLDER],
		faults: [{ mentions: [FOLDER] }],
	},
	{
		name: '2.4 a scope glob the wiring check cannot judge: names it',
		rows: [noneRowOf('no production path')],
		scope: ['src/dataflow/**/*.ts'],
		lotPaths: [SUBSCRIBE_FILE],
		faults: [{ mentions: ['src/dataflow/**/*.ts'] }],
	},
	{
		name: '2.4 scope holds a production file: names it',
		rows: [noneRowOf('no production path')],
		scope: [SUBSCRIBE_FILE],
		faults: [{ mentions: [SUBSCRIBE_FILE] }],
	},
	{
		name: '2.4 test file and production file: names the production one only',
		rows: [noneRowOf('no production path')],
		scope: [SUBSCRIBE_TEST, SUBSCRIBE_FILE],
		faults: [{ mentions: [SUBSCRIBE_FILE], excludes: [SUBSCRIBE_TEST] }],
	},
	{
		name: '2.4 scope of test files only: passes',
		rows: [noneRowOf('no production path')],
		scope: [SUBSCRIBE_TEST],
		faults: [],
	},
	// 2.5: none, new files only
	{
		name: '2.5 scope file exists at the base: names it',
		rows: [noneRowOf('new files only')],
		scope: [SUBSCRIBE_FILE],
		faults: [{ mentions: [SUBSCRIBE_FILE] }],
	},
	{
		name: '2.5 one new file and one at the base: names the one at the base only',
		rows: [noneRowOf('new files only')],
		scope: [NEW_FILE, SUBSCRIBE_FILE],
		faults: [{ mentions: [SUBSCRIBE_FILE], excludes: [NEW_FILE] }],
	},
	{
		name: '2.5 scope folder cannot be judged: names it',
		rows: [noneRowOf('new files only')],
		scope: [FOLDER],
		faults: [{ mentions: [FOLDER] }],
	},
	{
		name: '2.5 scope folder written without a trailing slash: names it',
		rows: [noneRowOf('new files only')],
		scope: [FOLDER.slice(0, -1)],
		faults: [{ mentions: [FOLDER.slice(0, -1)] }],
	},
	{
		name: '2.5 scope file absent at the base: passes',
		rows: [noneRowOf('new files only')],
		scope: [NEW_FILE],
		faults: [],
	},
	{
		name: '2.5 a test file at the base is not production: passes',
		rows: [noneRowOf('new files only')],
		scope: [NEW_FILE, SUBSCRIBE_TEST],
		files: { [SUBSCRIBE_TEST]: TEST_FILE_TEXT },
		faults: [],
	},
	{
		name: '2.5 a scope glob the wiring check cannot judge: names it',
		rows: [noneRowOf('new files only')],
		scope: ['src/dataflow/**/*.ts'],
		lotPaths: [SUBSCRIBE_FILE],
		faults: [{ mentions: ['src/dataflow/**/*.ts'] }],
	},
	// 2.6: a simulated start refuses a wiring fault as a real start
	{
		name: '2.6 simulated, no row for the brief: refused',
		rows: [otherRowOf('other-feature:1')],
		simulated: true,
		faults: [{ mentions: ['none', 'reason'] }],
	},
	{
		name: '2.6 simulated, step past the count: refused',
		rows: [GOOD, otherRowOf('9')],
		simulated: true,
		faults: [{ mentions: ['other', '9', '1'] }],
	},
	{
		name: '2.6 simulated, false none row: refused',
		rows: [noneRowOf('no production path')],
		scope: [SUBSCRIBE_FILE],
		simulated: true,
		faults: [{ mentions: [SUBSCRIBE_FILE] }],
	},
	{
		name: '2.6 simulated, no fault: no refusal',
		rows: [GOOD],
		simulated: true,
		faults: [],
	},
]

/** The whole plan and brief of a spec. */
function caseOf(spec: Spec): RowsCase {
	const scope =
		spec.scope === undefined
			? {}
			: { scope: spec.scope, lots: [{ paths: spec.lotPaths ?? spec.scope, message: 'feat: x' }] }
	return {
		name: spec.name,
		plan: wiringPlanOf({ sections: wiringSectionOf({ rows: spec.rows }) }),
		brief: wiringBriefOf({
			...scope,
			steps: spec.twoSteps ? [WIRING_STEP_ONE, WIRING_STEP_TWO] : [WIRING_STEP_ONE],
		}),
		files: spec.files,
		simulated: spec.simulated,
		faults: spec.faults,
	}
}

const CASES = SPECS.map(caseOf)

/** A word as a pattern. */
function escapeOf(word: string): string {
	return word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** A word as a whole word: no identifier character around it. */
function wordOf(word: string): string {
	return `(?<![\\w$])${escapeOf(word)}(?![\\w$])`
}

/** The pattern a detail must match: every word held, no excluded word held. */
function detailOf(fault: FaultCase): RegExp {
	const required = fault.mentions.map((word) => `(?=[\\s\\S]*${wordOf(word)})`)
	const excluded = (fault.excludes ?? []).map((word) => `(?![\\s\\S]*${wordOf(word)})`)
	return new RegExp(`^${[...required, ...excluded].join('')}`)
}

describe(
	'checkBrief: the rows a brief takes and the none row',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(CASES)('$name', ({ plan, brief, files, simulated, faults }) => {
			const { briefPath } = createWiringWorkspace({ plan, brief, files })
			const result = checkBrief({ briefPath, caseInsensitive: false, simulated })
			expect(result.refused.filter((refusal) => refusal.rule === 'wiring')).toEqual(
				faults.map((fault) => ({
					rule: 'wiring',
					field: 'plan',
					detail: expect.stringMatching(detailOf(fault)),
				})),
			)
			// a wiring fault, simulated or not, is a refusal: nothing is checked, nothing is a finding
			expect(result.checked === undefined).toBe(faults.length > 0)
		})
	},
)
