/** The alias lookup kept for the run (`select-host.ts`). */
import { memoisedLookup } from './select-host.ts'

import { describe, expect, it } from 'vitest'

describe('memoisedLookup', () => {
	it('two aliases, the first asked twice → each looked up once, the same answers', () => {
		const asked: string[] = []
		const lookup = memoisedLookup({
			lookup: ({ alias }) => (
				asked.push(alias),
				alias === 'github' ? 'github.com' : 'other.example'
			),
		})

		expect([
			lookup({ alias: 'github' }),
			lookup({ alias: 'github' }),
			lookup({ alias: 'work' }),
			asked,
		]).toEqual(['github.com', 'github.com', 'other.example', ['github', 'work']])
	})

	it('an alias whose lookup answers nothing, asked twice → looked up once', () => {
		const asked: string[] = []
		const lookup = memoisedLookup({ lookup: ({ alias }) => (asked.push(alias), undefined) })

		expect([lookup({ alias: 'gone' }), lookup({ alias: 'gone' }), asked]).toEqual([
			undefined,
			undefined,
			['gone'],
		])
	})
})
