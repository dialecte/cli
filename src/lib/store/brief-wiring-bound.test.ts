import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import {
	WIRING_SECOND_HEADING,
	WIRING_STEP_ONE,
	WIRING_STEP_TWO,
} from '../../../test/wiring-fixtures.constants.ts'
import {
	createWiringWorkspace,
	wiringBriefOf,
	wiringPlanOf,
	wiringRowOf,
	wiringSectionOf,
} from '../../../test/wiring-fixtures.ts'
import { checkBrief } from './brief.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { WiringStep } from '../../../test/wiring-fixtures.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** One refusal expected: the brief field it names, the whole words its detail must hold and must not hold. */
type FaultCase = { field: string; mentions: string[] }

/** A case as written: the table's rows, the brief's steps, the scope, the files committed on `main`. */
type Spec = {
	/** The design row (SM-1) the case belongs to, then what it shows. */
	name: string
	rows: string[]
	steps: WiringStep[]
	/** The brief's scope entries (also its one lot's paths); the valid brief's own when left out. */
	scope?: string[]
	files?: Record<string, string>
	/** One `wiring` refusal each; none: the plan passes. */
	faults: FaultCase[]
}

/** A case as run: the whole plan and the whole brief. */
type BoundCase = {
	name: string
	plan: string
	brief: Record<string, unknown>
	files?: Record<string, string>
	faults: FaultCase[]
}

const SUBSCRIBE_FILE = 'src/dataflow/subscribe.ts'
const OTHER_FILE = 'src/dataflow/other.ts'
const OLD_FILE = 'src/legacy/old.ts'
const PLAN = 'plan'
const FIRST = 'steps[0]'
const SECOND = 'steps[1]'
const OTHER_TEXT = 'export function other() {}\n'
const OLD_TEXT = 'export function subscribe() {}\n'
const USER_TEXT =
	"import { subscribe } from '../legacy/old.ts'\nexport function use() {\n\treturn subscribe()\n}\n"
const METHOD_TEXT = 'export class Box {\n  renamed() {}\n}\n'
const COMMENT_TEXT = '// function renamed() {}\nexport function subscribe() {}\n'
const CONST_TEXT = 'export const renamed = () => {}\n'
const TYPE_TEXT = 'export type renamed = string\n'
const EMOJI_TEXT = "const label = '🚀🚀🚀'\nexport function subscribe() {}\n"
const FULL_STEP = [1, 2, 3, 4, 5, 6].map((count) => `call ${count} -> the data set is kept`)

const GOOD = wiringRowOf({ note: 'good row' })

/** A row of the step `step`, site `site` declared in `file`, bound `row`. */
function rowOf(params: { site: string; step?: string; file?: string }): string {
	return wiringRowOf({
		site: `\`${params.site}\``,
		file: `\`${params.file ?? OTHER_FILE}\``,
		step: params.step ?? '1',
		note: `${params.site} row`,
	})
}

/** The brief's step 1 with the behaviours given (each `<when> -> <then>`). */
function firstOf(behaviours: string[]): WiringStep {
	return { ...WIRING_STEP_ONE, behaviours }
}

/** The brief's step 2 with the behaviours given. */
function secondOf(behaviours: string[]): WiringStep {
	return { title: 'drop a subscription', spec: WIRING_SECOND_HEADING, behaviours }
}

const NAMELESS_ONE = firstOf([
	'a data set with no subscriber -> one ExtRef per attribute',
	'an existing ExtRef -> left as it is',
])
const NAMELESS_TWO = secondOf(['a data set with a subscriber -> it is dropped'])
const BOTH_IN_ONE = firstOf(['`subscribe` calls `other` -> one ExtRef per attribute'])

const SPECS: Spec[] = [
	// 3.1: a row site no behaviour of its step names
	{
		name: '3.1 pass: bound, at base, in scope',
		rows: [GOOD],
		steps: [WIRING_STEP_ONE],
		faults: [],
	},
	{
		name: '3.1 no behaviour names the site',
		rows: [GOOD],
		steps: [NAMELESS_ONE],
		faults: [{ field: FIRST, mentions: ['subscribe', '1'] }],
	},
	{
		name: '3.1 pass: the site declared after an emoji string is found',
		rows: [GOOD],
		steps: [WIRING_STEP_ONE],
		files: { [SUBSCRIBE_FILE]: EMOJI_TEXT },
		faults: [],
	},
	{
		name: '3.1 full step, no behaviour names the site: split it or mark compile',
		rows: [GOOD],
		steps: [firstOf(FULL_STEP)],
		faults: [{ field: FIRST, mentions: ['subscribe', 'split', 'compile', 'lot start'] }],
	},
	// 3.2: the name without backticks does not bind
	{
		name: '3.2 bare word does not bind',
		rows: [GOOD],
		steps: [firstOf(['a data set with no subscriber -> subscribe adds one ExtRef'])],
		faults: [{ field: FIRST, mentions: ['subscribe', '1'] }],
	},
	{
		name: '3.2 a longer backticked name does not bind',
		rows: [GOOD],
		steps: [firstOf(['a data set with no subscriber -> `subscribeAll` adds one ExtRef'])],
		faults: [{ field: FIRST, mentions: ['subscribe', '1'] }],
	},
	// 3.3: another step only
	{
		name: '3.3 only step 1 names a step 2 site',
		rows: [wiringRowOf({ step: '2', note: 'step two row' })],
		steps: [WIRING_STEP_ONE, NAMELESS_TWO],
		faults: [{ field: SECOND, mentions: ['subscribe', '2'] }],
	},
	{
		name: '3.3 only step 2 names a step 1 site',
		rows: [GOOD],
		steps: [NAMELESS_ONE, WIRING_STEP_TWO],
		faults: [{ field: FIRST, mentions: ['subscribe', '1'] }],
	},
	{
		name: '3.3 one site, two rows: step 2 alone',
		rows: [GOOD, wiringRowOf({ step: '2', note: 'step two row' })],
		steps: [WIRING_STEP_ONE, NAMELESS_TWO],
		faults: [{ field: SECOND, mentions: ['subscribe', '2'] }],
	},
	{
		name: '3.3 pass: each step names its own row',
		rows: [GOOD, wiringRowOf({ step: '2', note: 'step two row' })],
		steps: [WIRING_STEP_ONE, WIRING_STEP_TWO],
		faults: [],
	},
	// 3.4: two row sites in one behaviour bind neither
	{
		name: '3.4 two sites in one behaviour',
		rows: [GOOD, rowOf({ site: 'other' })],
		steps: [BOTH_IN_ONE],
		files: { [OTHER_FILE]: OTHER_TEXT },
		faults: [
			{ field: FIRST, mentions: ['subscribe', 'other'] },
			{ field: FIRST, mentions: ['subscribe', 'other'] },
		],
	},
	{
		name: '3.4 one site bound alone, the other shared',
		rows: [GOOD, rowOf({ site: 'other' })],
		steps: [firstOf([...BOTH_IN_ONE.behaviours, '`subscribe` again -> left as it is'])],
		files: { [OTHER_FILE]: OTHER_TEXT },
		faults: [{ field: FIRST, mentions: ['subscribe', 'other'] }],
	},
	{
		name: '3.4 pass: one behaviour per site',
		rows: [GOOD, rowOf({ site: 'other' })],
		steps: [
			firstOf([
				'a data set with no subscriber -> `subscribe` adds one ExtRef',
				'an unknown data set -> `other` leaves it as it is',
			]),
		],
		files: { [OTHER_FILE]: OTHER_TEXT },
		faults: [],
	},
	{
		name: '3.4 two sites, one in each step: bound',
		rows: [GOOD, rowOf({ site: 'other', step: '2' })],
		steps: [WIRING_STEP_ONE, secondOf(['a data set with a subscriber -> `other` drops it'])],
		files: { [OTHER_FILE]: OTHER_TEXT },
		faults: [],
	},
	// 3.5: the site's file does not declare it at the base
	{
		name: '3.5 the file declares another name',
		rows: [rowOf({ site: 'renamed', file: SUBSCRIBE_FILE })],
		steps: [firstOf(['a data set with no subscriber -> `renamed` adds one ExtRef'])],
		faults: [{ field: PLAN, mentions: ['renamed', SUBSCRIBE_FILE] }],
	},
	{
		name: '3.5 the file is absent at the base',
		rows: [rowOf({ site: 'created', file: 'src/dataflow/created.ts' })],
		steps: [firstOf(['a data set with no subscriber -> `created` adds one ExtRef'])],
		faults: [{ field: PLAN, mentions: ['created', 'src/dataflow/created.ts'] }],
	},
	{
		name: '3.5 the name only in a comment',
		rows: [rowOf({ site: 'renamed', file: SUBSCRIBE_FILE })],
		steps: [firstOf(['a data set with no subscriber -> `renamed` adds one ExtRef'])],
		files: { [SUBSCRIBE_FILE]: COMMENT_TEXT },
		faults: [{ field: PLAN, mentions: ['renamed', SUBSCRIBE_FILE] }],
	},
	{
		name: '3.5 the name only as a method',
		rows: [rowOf({ site: 'renamed', file: SUBSCRIBE_FILE })],
		steps: [firstOf(['a data set with no subscriber -> `renamed` adds one ExtRef'])],
		files: { [SUBSCRIBE_FILE]: METHOD_TEXT },
		faults: [{ field: PLAN, mentions: ['renamed', SUBSCRIBE_FILE] }],
	},
	{
		name: '3.5 pass: a const declaration',
		rows: [rowOf({ site: 'renamed', file: SUBSCRIBE_FILE })],
		steps: [firstOf(['a data set with no subscriber -> `renamed` adds one ExtRef'])],
		files: { [SUBSCRIBE_FILE]: CONST_TEXT },
		faults: [],
	},
	{
		name: '3.5 pass: a type declaration',
		rows: [rowOf({ site: 'renamed', file: SUBSCRIBE_FILE })],
		steps: [firstOf(['a data set with no subscriber -> `renamed` adds one ExtRef'])],
		files: { [SUBSCRIBE_FILE]: TYPE_TEXT },
		faults: [],
	},
	// 3.6: the site file or the old export file outside the scope
	{
		name: '3.6 the site file is outside the scope',
		rows: [GOOD],
		steps: [WIRING_STEP_ONE],
		scope: [OTHER_FILE],
		faults: [{ field: PLAN, mentions: ['subscribe', SUBSCRIBE_FILE] }],
	},
	{
		name: '3.6 pass: a plain scope entry holds it',
		rows: [GOOD],
		steps: [WIRING_STEP_ONE],
		scope: [SUBSCRIBE_FILE],
		faults: [],
	},
	{
		name: '3.6 the old export file is outside',
		rows: [
			wiringRowOf({
				site: '`use`',
				bound: 'compile',
				oldExport: `\`subscribe\` in \`${OLD_FILE}\``,
				note: 'caller of the old export',
			}),
		],
		steps: [NAMELESS_ONE],
		files: { [OLD_FILE]: OLD_TEXT, [SUBSCRIBE_FILE]: USER_TEXT },
		faults: [{ field: PLAN, mentions: [OLD_FILE, 'use'] }],
	},
	{
		name: '3.6 pass: a folder entry holds the old file',
		rows: [
			wiringRowOf({
				site: '`use`',
				bound: 'compile',
				oldExport: `\`subscribe\` in \`${OLD_FILE}\``,
				note: 'caller of the old export',
			}),
		],
		steps: [NAMELESS_ONE],
		scope: ['src/dataflow/', 'src/legacy/'],
		files: { [OLD_FILE]: OLD_TEXT, [SUBSCRIBE_FILE]: USER_TEXT },
		faults: [],
	},
]

/** The whole plan and brief of a spec. */
function caseOf(spec: Spec): BoundCase {
	const scope =
		spec.scope === undefined
			? {}
			: { scope: spec.scope, lots: [{ paths: spec.scope, message: 'feat: x' }] }
	return {
		name: spec.name,
		plan: wiringPlanOf({ sections: wiringSectionOf({ rows: spec.rows }) }),
		brief: wiringBriefOf({ ...scope, steps: spec.steps }),
		files: spec.files,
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

/** The pattern a detail must match: every word held. */
function detailOf(fault: FaultCase): RegExp {
	const required = fault.mentions.map((word) => `(?=[\\s\\S]*${wordOf(word)})`)
	return new RegExp(`^${required.join('')}`)
}

describe('checkBrief: lot start binds each row site', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(CASES)('$name', ({ plan, brief, files, faults }) => {
		const { briefPath } = createWiringWorkspace({ plan, brief, files })
		const result = checkBrief({ briefPath, caseInsensitive: false })
		expect(result.refused.filter((refusal) => refusal.rule === 'wiring')).toEqual(
			faults.map((fault) => ({
				rule: 'wiring',
				field: fault.field,
				detail: expect.stringMatching(detailOf(fault)),
			})),
		)
		// a wiring fault is a refusal: nothing is checked
		expect(result.checked === undefined).toBe(faults.length > 0)
	})
})
