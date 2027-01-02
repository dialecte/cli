/** What a run cost in one index (OBU-1, D3): the parts that cost, times the asked tier's weight. */
import { costIndexOf } from './cost-index.ts'

import { describe, expect, it } from 'vitest'

import type { ServedWord } from './served-model.types.ts'
import type { ReportedTokens, StationTokenTotal } from './token-totals.types.ts'

/** 520 tokens cost (input, output, cache write); the 3000 read from the cache do not. */
const PARTS: ReportedTokens = { input: 100, output: 20, cacheRead: 3000, cacheWrite: 400 }

const UNKNOWN: StationTokenTotal = { value: null, exactness: 'unknown' }

type CostRow = {
	name: string
	tokens: ReportedTokens | null
	tier: string | null
	served: ServedWord
	expected: StationTokenTotal
}

const COST_ROWS: CostRow[] = [
	{
		name: 'standard, served as asked -> 520 x 4, the cache read left out, exact',
		tokens: PARTS,
		tier: 'standard',
		served: 'asked',
		expected: { value: 2080, exactness: 'exact' },
	},
	{
		name: 'fast -> 520 x 1',
		tokens: PARTS,
		tier: 'fast',
		served: 'asked',
		expected: { value: 520, exactness: 'exact' },
	},
	{
		name: 'frontier -> 520 x 48',
		tokens: PARTS,
		tier: 'frontier',
		served: 'asked',
		expected: { value: 24_960, exactness: 'exact' },
	},
	{
		name: 'strong, tokens marked a lower bound -> 520 x 16, at least',
		tokens: { ...PARTS, atLeast: true },
		tier: 'strong',
		served: 'asked',
		expected: { value: 8320, exactness: 'atLeast' },
	},
	{
		name: 'no cache write -> the known parts, at least',
		tokens: { input: 100, output: 20, cacheRead: 3000 },
		tier: 'standard',
		served: 'asked',
		expected: { value: 480, exactness: 'atLeast' },
	},
	{
		name: 'every costing part reported as 0 -> 0, exact',
		tokens: { input: 0, output: 0, cacheRead: 3000, cacheWrite: 0 },
		tier: 'standard',
		served: 'asked',
		expected: { value: 0, exactness: 'exact' },
	},
	{
		name: 'a total beside the parts -> the parts alone count',
		tokens: { ...PARTS, total: 9999 },
		tier: 'standard',
		served: 'asked',
		expected: { value: 2080, exactness: 'exact' },
	},
	{
		name: 'only a total -> unknown',
		tokens: { total: 3520 },
		tier: 'standard',
		served: 'asked',
		expected: UNKNOWN,
	},
	{
		name: 'only the cache read, no part that costs -> unknown',
		tokens: { cacheRead: 3000 },
		tier: 'standard',
		served: 'asked',
		expected: UNKNOWN,
	},
	{
		name: 'no tokens -> unknown',
		tokens: null,
		tier: 'standard',
		served: 'asked',
		expected: UNKNOWN,
	},
	{
		name: 'served mixed -> unknown',
		tokens: PARTS,
		tier: 'standard',
		served: 'mixed',
		expected: UNKNOWN,
	},
	{
		name: 'served by another model -> unknown',
		tokens: PARTS,
		tier: 'standard',
		served: 'other',
		expected: UNKNOWN,
	},
	{
		name: 'served unknown -> unknown',
		tokens: PARTS,
		tier: 'standard',
		served: 'unknown',
		expected: UNKNOWN,
	},
	{
		name: 'a tier that is no tier name -> unknown',
		tokens: PARTS,
		tier: 'alpha',
		served: 'asked',
		expected: UNKNOWN,
	},
	{
		name: 'no tier -> unknown',
		tokens: PARTS,
		tier: null,
		served: 'asked',
		expected: UNKNOWN,
	},
]

describe('costIndexOf', () => {
	for (const row of COST_ROWS)
		it(row.name, () => {
			expect(costIndexOf({ tokens: row.tokens, tier: row.tier, served: row.served })).toEqual(
				row.expected,
			)
		})
})
