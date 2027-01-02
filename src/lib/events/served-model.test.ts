/** Whether the model that answered is the one the run set (OBU-1, D2); the names are made up. */
import { servedWordOf } from './served-model.ts'

import { describe, expect, it } from 'vitest'

import type { ServedWord } from './served-model.types.ts'

type ServedRow = {
	name: string
	set: string | null
	served: string | null
	expected: ServedWord
}

const SERVED_ROWS: ServedRow[] = [
	{
		name: 'a set name of one word that is a word of the served name -> asked',
		set: 'alpha',
		served: 'maker-alpha-5-6',
		expected: 'asked',
	},
	{
		name: 'the same name in another letter case -> asked',
		set: 'Beta',
		served: 'beta',
		expected: 'asked',
	},
	{
		name: 'a set name of several words equal to the served one, letter case aside -> asked',
		set: 'code-x-2',
		served: 'Code-X-2',
		expected: 'asked',
	},
	{
		name: 'two served names joined by +, both holding the set word -> asked',
		set: 'alpha',
		served: 'maker-alpha-5-6+maker-alpha-5-5',
		expected: 'asked',
	},
	{
		name: 'two served names joined by +, one holding the set word -> mixed',
		set: 'alpha',
		served: 'maker-alpha-5-6+maker-gamma-5-5',
		expected: 'mixed',
	},
	{
		name: 'a served name without the set word -> other',
		set: 'alpha',
		served: 'maker-gamma-5-5',
		expected: 'other',
	},
	{
		name: 'a set word that is only a part of a served word -> other',
		set: 'alph',
		served: 'maker-alpha-5-6',
		expected: 'other',
	},
	{
		name: 'a set name of several words that the served one only begins with -> other',
		set: 'code-x-2',
		served: 'code-x-2-flash',
		expected: 'other',
	},
	{
		name: 'no served name -> unknown',
		set: 'alpha',
		served: null,
		expected: 'unknown',
	},
	{
		name: 'no set model -> unknown',
		set: null,
		served: 'maker-alpha-5-6',
		expected: 'unknown',
	},
]

describe('servedWordOf', () => {
	for (const row of SERVED_ROWS)
		it(row.name, () => {
			expect(servedWordOf({ set: row.set, served: row.served })).toBe(row.expected)
		})
})
