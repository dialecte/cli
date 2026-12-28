/** The row a pair line's hot entries print: the rebase text on a clean pair, the land-order text on a held one (P4). */
import { forecastHotRowText } from './forecast-view.ts'

import { describe, expect, it } from 'vitest'

import type { LotStatusForecastVerdict } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { ForecastRunLine, HotFileEntry } from './forecast.types.ts'

const REBASE_SUFFIX = ': the second lot to land rebases'
const ORDER_SUFFIX =
	': the owner decides the land order; the other lot waits, or goes ahead with --overlap-ok naming that order'

const SIDE = { commit: null, snapshot: null, dirty: null }

/** A pair line of a verdict, whole, with the hot keys it is given. */
function lineOf(params: {
	verdict: LotStatusForecastVerdict
	hot?: HotFileEntry[]
	moreHot?: number
}): ForecastRunLine {
	return {
		schema: 1,
		run: 'run',
		at: '2026-12-22T09:00:00.000Z',
		trigger: 'forecast',
		of: 2,
		self: SIDE,
		main: { ref: 'origin/main', commit: null },
		against: '0711',
		other: SIDE,
		verdict: params.verdict,
		shared: ['src/a.ts'],
		...(params.hot ? { hot: params.hot } : {}),
		...(params.moreHot ? { moreHot: params.moreHot } : {}),
	}
}

const ENTRY_A: HotFileEntry = { path: 'src/a.ts', glob: 'src/a.ts', owner: 'E' }
const ENTRY_A_READ: HotFileEntry = { ...ENTRY_A, side: 'read' }
const ENTRY_B: HotFileEntry = { path: 'src/b.ts', glob: 'src/*.ts', owner: 'Q' }

const CASES: readonly { name: string; line: ForecastRunLine; expected: string | undefined }[] = [
	{
		name: 'a clean line with one entry -> the rebase text naming the path and its owner',
		line: lineOf({ verdict: 'clean', hot: [ENTRY_A] }),
		expected: `hot src/a.ts (owner E)${REBASE_SUFFIX}`,
	},
	{
		name: 'a clean line with an entry holding a side -> the entry names its side',
		line: lineOf({ verdict: 'clean', hot: [ENTRY_A_READ] }),
		expected: `hot src/a.ts (owner E, read side)${REBASE_SUFFIX}`,
	},
	{
		name: 'a conflict line with two entries -> the land-order text, the entries joined by a comma',
		line: lineOf({ verdict: 'conflict', hot: [ENTRY_A, ENTRY_B] }),
		expected: `hot src/a.ts (owner E), src/b.ts (owner Q)${ORDER_SUFFIX}`,
	},
	{
		name: 'an exclusive line with an entry -> the land-order text',
		line: lineOf({ verdict: 'exclusive', hot: [ENTRY_A] }),
		expected: `hot src/a.ts (owner E)${ORDER_SUFFIX}`,
	},
	{
		name: 'a clean line with entries and moreHot 3 -> the entries, then how many more',
		line: lineOf({ verdict: 'clean', hot: [ENTRY_A], moreHot: 3 }),
		expected: `hot src/a.ts (owner E), 3 more${REBASE_SUFFIX}`,
	},
	{
		name: 'a clean line without hot entries -> no row',
		line: lineOf({ verdict: 'clean' }),
		expected: undefined,
	},
	{
		name: 'an unknown line without hot entries -> no row',
		line: { ...lineOf({ verdict: 'unknown' }), reason: 'why' },
		expected: undefined,
	},
]

describe('the hot row of a pair line', () => {
	for (const each of CASES) {
		it(each.name, () => {
			expect(forecastHotRowText(each.line)).toBe(each.expected)
		})
	}
})
