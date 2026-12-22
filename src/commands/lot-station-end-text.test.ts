/**
 * The words that say an end takes its start's key (RND-1 design 3.5, X1): the `station` clause of the command map holds
 * the literal sentences, `doc/commands/lot.md` holds them too and equals what the command map generates. Literals,
 * since step 2 adds no constant for them.
 */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { checkReferencePages } from '../lib/command-map/command-reference.ts'
import { listedCommands } from '../lib/command-map/render-help.ts'

import { describe, expect, it } from 'vitest'

const PACKAGE_ROOT = resolve(import.meta.dirname, '..', '..')

const LOT_PAGE = 'doc/commands/lot.md'

/** The `station` clause of the lot command's map entry. */
function stationClause(): string {
	const lot = listedCommands().find((command) => command.name === 'lot')
	return lot?.entry.notes?.find((note) => note.startsWith('station - appends')) ?? ''
}

/** The page's text with its line breaks and the indent of its wrapped lines folded into single spaces. */
function lotPageText(): string {
	return readFileSync(join(PACKAGE_ROOT, LOT_PAGE), 'utf8').replace(/\s+/g, ' ')
}

const SENTENCES: { name: string; text: string; present: boolean }[] = [
	{
		name: "an end takes its start's step, round and attempt; a field it names must be its start's",
		text: "an end takes its start's step, round and attempt; a field it names must be its start's",
		present: true,
	},
	{
		name: 'the retry repeats the last end of its station that agrees once both are completed from their starts',
		text: 'repeats the last end of its station that agrees with it once both are completed from their starts, with the same fields',
		present: true,
	},
	{
		name: 'the --event repeat compares fields as completed from the start',
		text: 'fields compared as completed from the start',
		present: true,
	},
	{
		name: 'the retry sentence of before (the last such end) is gone',
		text: 'else repeats the last such end carrying a cost field with the same fields',
		present: false,
	},
]

describe('the station clause of the command map', () => {
	it.each(SENTENCES)('X1: $name', ({ text, present }) => {
		expect(stationClause().includes(text)).toBe(present)
	})
})

describe('doc/commands/lot.md', () => {
	it.each(SENTENCES)('X1: $name', ({ text, present }) => {
		expect(lotPageText().includes(text)).toBe(present)
	})

	it('X1: the page equals what the command map generates', () => {
		const faults = checkReferencePages({ root: PACKAGE_ROOT }).faults

		expect(faults.filter((fault) => fault.path === LOT_PAGE)).toEqual([])
	})
})
