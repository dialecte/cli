/**
 * R23 (SGN-1 step 5): the row `VERB_PLACES` gives the words of `lot scope`: an add, beside a drop too, has its own row
 * of the main checkout; a drop alone keeps the signer row.
 */
import { verbPlaceOf } from './verb-places.ts'

import { describe, expect, it } from 'vitest'

const SIGNED = ['--by', 'person-a', '--reason', 'r']

const ROWS: { title: string; argv: string[]; place: string }[] = [
	{ title: 'an add', argv: ['scope', 'x', '--add', 'src/y.ts', ...SIGNED], place: 'main' },
	{
		title: 'an add beside a drop',
		argv: ['scope', 'x', '--drop', 'src/x.ts', '--add', 'src/y.ts', ...SIGNED],
		place: 'main',
	},
	{ title: 'a drop alone', argv: ['scope', 'x', '--drop', 'src/x.ts', ...SIGNED], place: 'signer' },
]

describe('verbPlaceOf - lot scope', () => {
	it.each(ROWS)('$title -> $place', ({ argv, place }) => {
		const row = verbPlaceOf({ argv })

		expect(row?.place).toBe(place)
	})
})
