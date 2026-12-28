import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import {
	WIRING_HEADER,
	WIRING_HEADING,
	WIRING_STEP_ONE,
	WIRING_STEP_TWO,
} from '../../../test/wiring-fixtures.constants.ts'
import {
	createWiringWorkspace,
	lineOfMarker,
	wiringBriefOf,
	wiringPlanOf,
	wiringRowOf,
	wiringSectionOf,
} from '../../../test/wiring-fixtures.ts'
import { checkBrief } from './brief.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LotStatusRefusal } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** Where a refusal must point: the plan line holding `marker` (the `nth` such line), none for the heading faults. */
type FaultAt = { marker: string; nth?: number }

type TableCase = {
	/** The design row (SM-1) the case belongs to, then what it shows. */
	name: string
	plan: string
	/** One refusal each: the plan lines it names and the words (heading, column) its detail holds; none: it passes. */
	faults: { at?: FaultAt[]; mentions: string[]; excludes?: string[] }[]
}

const COLUMNS = ['Site', 'File', 'Step', 'Bound', 'Old export', 'Note']

/** The names of the other five columns: a detail naming the right column holds none of them. */
function othersOf(column: string): string[] {
	return COLUMNS.filter((name) => name !== column)
}

const FAULTY = 'faulty row'
const GOOD = wiringRowOf({ note: 'good row' })

/** A table of the valid row then `rows`. */
function tableOf(rows: string[]): string {
	return wiringPlanOf({ sections: wiringSectionOf({ rows: [GOOD, ...rows] }) })
}

/** The valid row then one row whose cells are off the form in the column `column`. */
function cellCase(params: {
	name: string
	cells: Parameters<typeof wiringRowOf>[0]
	column: string
}): TableCase {
	return {
		name: params.name,
		plan: tableOf([wiringRowOf({ site: '`faulty`', ...params.cells, note: FAULTY })]),
		faults: [
			{ at: [{ marker: FAULTY }], mentions: [params.column], excludes: othersOf(params.column) },
		],
	}
}

const CASES: TableCase[] = [
	// 1.1: no heading, or a heading that is not the exact line
	{
		name: '1.1 no heading',
		plan: wiringPlanOf({ sections: [] }),
		faults: [{ mentions: [WIRING_HEADING] }],
	},
	{
		name: '1.1 heading of level three',
		plan: wiringPlanOf({ sections: wiringSectionOf({ heading: '### Wiring sites' }) }),
		faults: [{ mentions: [WIRING_HEADING] }],
	},
	{
		name: '1.1 heading in other letters',
		plan: wiringPlanOf({ sections: wiringSectionOf({ heading: '## Wiring Sites' }) }),
		faults: [{ mentions: [WIRING_HEADING] }],
	},
	// 1.2: a second heading, a header off the six columns
	{
		name: '1.2 second heading',
		plan: wiringPlanOf({
			sections: [
				...wiringSectionOf(),
				'',
				...wiringSectionOf({
					rows: [wiringRowOf({ site: '`other`', step: 'out', bound: '-', note: 'second' })],
				}),
			],
		}),
		faults: [{ at: [{ marker: WIRING_HEADING, nth: 2 }], mentions: [WIRING_HEADING] }],
	},
	{
		name: '1.2 header column renamed',
		plan: wiringPlanOf({
			sections: wiringSectionOf({ header: '| Site | File | Step | Bound | Old export | Why |' }),
		}),
		faults: [{ at: [{ marker: '| Why |' }], mentions: ['Note'] }],
	},
	{
		name: '1.2 header of five columns',
		plan: wiringPlanOf({
			sections: wiringSectionOf({ header: '| Site | File | Step | Bound | Old export |' }),
		}),
		faults: [{ at: [{ marker: '| Old export |' }], mentions: ['Note'] }],
	},
	{
		name: '1.2 header of seven columns',
		plan: wiringPlanOf({ sections: wiringSectionOf({ header: `${WIRING_HEADER} Owner |` }) }),
		faults: [{ at: [{ marker: 'Owner' }], mentions: ['Note'] }],
	},
	{
		name: '1.2 header columns in another order',
		plan: wiringPlanOf({
			sections: wiringSectionOf({ header: '| File | Site | Step | Bound | Old export | Note |' }),
		}),
		faults: [{ at: [{ marker: '| File | Site' }], mentions: ['Site'] }],
	},
	{
		name: '1.2 no header, a row first',
		plan: wiringPlanOf({
			sections: wiringSectionOf({
				header: null,
				separator: null,
				rows: [wiringRowOf({ note: FAULTY })],
			}),
		}),
		faults: [{ at: [{ marker: FAULTY }], mentions: ['header'] }],
	},
	// 1.3: a cell off its form, line and column
	cellCase({ name: '1.3 site without backticks', cells: { site: 'subscribe' }, column: 'Site' }),
	cellCase({ name: '1.3 site with a space', cells: { site: '`two words`' }, column: 'Site' }),
	cellCase({ name: '1.3 site of two identifiers', cells: { site: '`a`, `b`' }, column: 'Site' }),
	cellCase({
		name: '1.3 file without backticks',
		cells: { file: 'src/dataflow/subscribe.ts' },
		column: 'File',
	}),
	cellCase({ name: '1.3 file absolute', cells: { file: '`/src/a.ts`' }, column: 'File' }),
	cellCase({ name: '1.3 file with a dotdot', cells: { file: '`src/../a.ts`' }, column: 'File' }),
	cellCase({ name: '1.3 file a dash on a site', cells: { file: '-' }, column: 'File' }),
	cellCase({
		name: '1.3 file on a none row',
		cells: {
			site: 'none',
			file: '`src/a.ts`',
			step: '-',
			bound: '-',
			oldExport: '-',
			note: 'no production path',
		},
		column: 'File',
	}),
	cellCase({
		name: '1.3 none row with another note',
		cells: { site: 'none', file: '-', step: '-', bound: '-', oldExport: '-' },
		column: 'Note',
	}),
	cellCase({ name: '1.3 step not a number', cells: { step: 'first' }, column: 'Step' }),
	cellCase({ name: '1.3 step zero', cells: { step: '0' }, column: 'Step' }),
	cellCase({
		name: '1.3 step with an empty number',
		cells: { step: 'other-feature:' },
		column: 'Step',
	}),
	cellCase({ name: '1.3 step with an empty feature', cells: { step: ':2' }, column: 'Step' }),
	cellCase({ name: '1.3 bound unknown', cells: { bound: 'maybe' }, column: 'Bound' }),
	cellCase({ name: '1.3 bound a dash on a step', cells: { bound: '-' }, column: 'Bound' }),
	cellCase({
		name: '1.3 bound row on an out row',
		cells: { step: 'out', bound: 'row' },
		column: 'Bound',
	}),
	cellCase({
		name: '1.3 old export on a row bound',
		cells: { oldExport: '`subscribe` in `src/a.ts`' },
		column: 'Old export',
	}),
	cellCase({
		name: '1.3 old export of the wrong form',
		cells: { bound: 'compile', oldExport: '`subscribe` from `src/a.ts`' },
		column: 'Old export',
	}),
	cellCase({
		name: '1.3 old export without backticks',
		cells: { bound: 'compile', oldExport: 'subscribe in src/a.ts' },
		column: 'Old export',
	}),
	// 1.4: a pipe in a Note or inside backticks stays in its cell
	{
		name: '1.4 pipes in a note, then a bad step',
		plan: tableOf([
			wiringRowOf({ site: '`other`', step: 'out', bound: '-', note: 'a | b | c | d | e | f' }),
			wiringRowOf({ site: '`faulty`', step: 'first', note: FAULTY }),
		]),
		faults: [{ at: [{ marker: FAULTY }], mentions: ['Step'], excludes: othersOf('Step') }],
	},
	{
		name: '1.4 backtick pipe in a note, bad bound',
		plan: tableOf([
			wiringRowOf({ site: '`other`', step: 'out', bound: '-', note: 'see `a|b|c|d|e|f` here' }),
			wiringRowOf({ site: '`faulty`', bound: 'maybe', note: FAULTY }),
		]),
		faults: [{ at: [{ marker: FAULTY }], mentions: ['Bound'], excludes: othersOf('Bound') }],
	},
	{
		name: '1.4 backtick pipe in a file, bad step',
		plan: tableOf([
			wiringRowOf({
				site: '`other`',
				file: '`src/a|b.ts`',
				step: 'out',
				bound: '-',
				note: 'pipe kept',
			}),
			wiringRowOf({ site: '`faulty`', step: 'first', note: FAULTY }),
		]),
		faults: [{ at: [{ marker: FAULTY }], mentions: ['Step'], excludes: othersOf('Step') }],
	},
	{
		name: '1.4 pipes in a note pass',
		plan: tableOf([
			wiringRowOf({ site: '`other`', step: 'out', bound: '-', note: 'a | b | c | d | e | f' }),
			wiringRowOf({
				site: '`third`',
				step: 'out',
				bound: '-',
				note: 'see `a|b` and an escaped \\| pipe',
			}),
		]),
		faults: [],
	},
	// 1.5: one site identifier twice in one step
	{
		name: '1.5 same site twice in step one',
		plan: tableOf([wiringRowOf({ file: '`src/index.ts`', note: 'twin row' })]),
		faults: [{ at: [{ marker: 'good row' }, { marker: 'twin row' }], mentions: ['subscribe'] }],
	},
	{
		name: '1.5 same site in two steps passes',
		plan: wiringPlanOf({
			sections: wiringSectionOf({ rows: [GOOD, wiringRowOf({ step: '2', note: 'step two row' })] }),
		}),
		faults: [],
	},
	{
		name: '1.5 same site out in two files passes',
		plan: tableOf([
			wiringRowOf({ site: '`other`', step: 'out', bound: '-', note: 'sweep a' }),
			wiringRowOf({
				site: '`other`',
				file: '`src/index.ts`',
				step: 'out',
				bound: '-',
				note: 'sweep b',
			}),
		]),
		faults: [],
	},
	// 1.6: an out row with an empty note
	{
		name: '1.6 out row with an empty note',
		plan: tableOf([wiringRowOf({ site: '`other`', step: 'out', bound: '-', note: '' })]),
		faults: [{ at: [{ marker: '`other`' }], mentions: ['Note'], excludes: othersOf('Note') }],
	},
	{
		name: '1.6 out row with a blank note',
		plan: tableOf([wiringRowOf({ site: '`other`', step: 'out', bound: '-', note: '   ' })]),
		faults: [{ at: [{ marker: '`other`' }], mentions: ['Note'], excludes: othersOf('Note') }],
	},
	{
		name: '1.6 other feature out row, empty note',
		plan: tableOf([
			wiringRowOf({ site: '`other`', step: 'other-feature:out', bound: '-', note: '' }),
		]),
		faults: [{ at: [{ marker: '`other`' }], mentions: ['Note'], excludes: othersOf('Note') }],
	},
	// every valid form at once
	{
		name: '1.3 every valid form passes',
		plan: tableOf([
			wiringRowOf({ site: '`other`', step: 'out', bound: '-', note: 'kept as it is' }),
			wiringRowOf({
				site: '`legacy`',
				file: '`src/old.ts`',
				step: 'other-feature:1',
				bound: 'compile',
				oldExport: '`legacy` in `src/old.ts`',
				note: 'the old export',
			}),
			wiringRowOf({ site: '`third`', step: 'other-feature:out', bound: '-', note: 'not ours' }),
			wiringRowOf({ site: '`fourth`', step: 'other-feature:2', note: 'later' }),
			wiringRowOf({ step: 'dataflow-subscribe:2', note: 'qualified by this feature' }),
		]),
		faults: [],
	},
]

/** A word as a pattern. */
function escapeOf(word: string): string {
	return word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** The pattern a refusal detail must match: every word, and every plan line as a whole number. */
function detailOf(params: { mentions: string[]; lines: number[]; excludes: string[] }): RegExp {
	const escaped = params.mentions.map(escapeOf)
	const lines = params.lines.map((line) => `(?<!\\d)${line}(?!\\d)`)
	const excluded = params.excludes.map((word) => `(?![\\s\\S]*${escapeOf(word)})`)
	const required = [...escaped, ...lines].map((part) => `(?=[\\s\\S]*${part})`)
	return new RegExp(`^${[...required, ...excluded].join('')}`)
}

describe('checkBrief: the wiring sites table', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(CASES)('$name', ({ plan, faults }) => {
		const { briefPath } = createWiringWorkspace({
			plan,
			brief: wiringBriefOf({ steps: [WIRING_STEP_ONE, WIRING_STEP_TWO] }),
		})
		const refused: LotStatusRefusal[] = checkBrief({ briefPath, caseInsensitive: false }).refused
		expect(refused.filter((refusal) => refusal.rule === 'wiring')).toEqual(
			faults.map((fault) => ({
				rule: 'wiring',
				field: 'plan',
				detail: expect.stringMatching(
					detailOf({
						mentions: fault.mentions,
						excludes: fault.excludes ?? [],
						lines: (fault.at ?? []).map((at) => lineOfMarker({ text: plan, ...at })),
					}),
				),
			})),
		)
	})
})
