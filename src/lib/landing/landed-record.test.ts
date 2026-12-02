/**
 * `landed.json`: the fact a verb that acts writes once a lot merged, read back whole; a file that does not read as a
 * fact is damage, never a landing; no file is no fact.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeOwnCommits } from '../../../test/landing-repository.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { readLanded, readLiveLanded, writeLanded } from './landed-record.ts'

import { describe, expect, it } from 'vitest'

import type { LandedFact } from './landed-record.types.ts'

const FACT: LandedFact = {
	schema: 1,
	how: 'tree',
	tip: 'a'.repeat(40),
	base: 'main',
	changeRequest: { number: 7, url: 'https://host.test/pull/7' },
	at: '2026-11-17T20:00:00.000Z',
}

describe('landed.json', () => {
	it('a fact written then read -> the same fact', () => {
		const lotFolder = temporaryFolder('dialecte-landed-')

		expect(writeLanded({ lotFolder, fact: FACT })).toBeUndefined()
		expect(readLanded({ lotFolder })).toEqual(FACT)
	})

	it.each<{ title: string; text: string; reason: string }>([
		{ title: 'torn JSON', text: '{"schema":1,"how":', reason: 'no JSON' },
		{
			title: 'an unknown evidence',
			text: JSON.stringify({ ...FACT, how: 'guess' }),
			reason: 'how is none of ancestor, host, tree',
		},
		{
			title: 'no tip',
			text: JSON.stringify({ ...FACT, tip: undefined }),
			reason: 'tip is no commit',
		},
		{
			title: 'a change request without its url',
			text: JSON.stringify({ ...FACT, changeRequest: { number: 7 } }),
			reason: 'changeRequest is not a change request record',
		},
	])('a landed.json with $title -> damaged naming why, never landed', ({ text, reason }) => {
		const lotFolder = temporaryFolder('dialecte-landed-')
		writeFileSync(join(lotFolder, 'landed.json'), text)

		expect(readLanded({ lotFolder })).toEqual({
			damage: `landed.json does not read as a landed fact: ${reason}`,
		})
	})

	it.each([
		{
			title: 'its pull as lot land wrote it',
			text: '{"schema":1,"how":"tree","tip":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","base":"main","pull":{"number":7,"url":"https://host.test/pull/7"},"at":"2026-11-17T20:00:00.000Z"}',
		},
		{
			title: 'its pull unreadable',
			text: '{"schema":1,"how":"tree","tip":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","base":"main","pull":"seven","at":"2026-11-17T20:00:00.000Z"}',
		},
	])(
		'a landed.json written before the change request key, $title -> read undamaged, no change request known',
		({ text }) => {
			const lotFolder = temporaryFolder('dialecte-landed-')
			writeFileSync(join(lotFolder, 'landed.json'), text)

			const read = readLanded({ lotFolder })

			expect(read).toEqual(JSON.parse(text))
			expect(read).not.toHaveProperty('changeRequest')
		},
	)

	it('no landed.json -> no fact', () => {
		expect(readLanded({ lotFolder: temporaryFolder('dialecte-landed-') })).toBeUndefined()
	})
})

/** The lot's own commit and a commit of main it never made. */
const OWN = 'b'.repeat(40)
const MAIN = 'c'.repeat(40)

type LiveRow = {
	title: string
	/** The lot's record. */
	record: string[]
	fact: LandedFact
	expected: unknown
}

const LIVE_ROWS: LiveRow[] = [
	{
		title:
			'H1: a recorded lot, an ancestor fact whose tip is not in its record -> stale, naming the tip',
		record: [OWN],
		fact: { ...FACT, how: 'ancestor', tip: MAIN },
		expected: { stale: { tip: MAIN } },
	},
	{
		title: 'a recorded lot, a tree fact whose tip is not in its record -> stale, naming the tip',
		record: [OWN],
		fact: { ...FACT, how: 'tree', tip: MAIN },
		expected: { stale: { tip: MAIN } },
	},
	{
		title: 'H2: a recorded lot, a fact whose tip is in its record -> the fact',
		record: [OWN],
		fact: { ...FACT, how: 'ancestor', tip: OWN },
		expected: { ...FACT, how: 'ancestor', tip: OWN },
	},
	{
		title:
			'H3: a recorded lot, a host fact whose tip is not in its record -> the fact (never stale)',
		record: [OWN],
		fact: { ...FACT, how: 'host', tip: MAIN },
		expected: { ...FACT, how: 'host', tip: MAIN },
	},
]

describe('readLiveLanded: a stale fact, read from files only', () => {
	for (const { title, record, fact, expected } of LIVE_ROWS)
		it(title, () => {
			const lotFolder = temporaryFolder('dialecte-landed-')
			writeLanded({ lotFolder, fact })
			writeOwnCommits({ lotFolder, commits: record })

			expect(readLiveLanded({ lotFolder })).toEqual(expected)
		})

	it('H4: a legacy lot (no record), an ancestor fact -> the fact (no record to judge by)', () => {
		const lotFolder = temporaryFolder('dialecte-landed-')
		const fact: LandedFact = { ...FACT, how: 'ancestor', tip: MAIN }
		writeLanded({ lotFolder, fact })

		expect(readLiveLanded({ lotFolder })).toEqual(fact)
	})
})
