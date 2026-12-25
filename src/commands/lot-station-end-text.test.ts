/**
 * The words that say an end names its run and takes its start's key (RND-1 design 3.5, X1; ERO-1 design D8): the
 * `station` clause of the command map holds the literal sentences, `doc/commands/lot.md` holds them too and equals what the command map generates. Literals,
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

/** The text of a note of the lot command's map entry that opens with `opening`. */
function noteOpeningWith(opening: string): string {
	const lot = listedCommands().find((command) => command.name === 'lot')
	return lot?.entry.notes?.find((note) => note.startsWith(opening)) ?? ''
}

/** The page's hand-written text: what lies outside the generated reference block, folded like `lotPageText`. */
function handWrittenText(): string {
	const page = readFileSync(join(PACKAGE_ROOT, LOT_PAGE), 'utf8')
	const start = page.indexOf('<!-- dialecte-reference:')
	const end = page.indexOf('<!-- /dialecte-reference -->')
	return `${page.slice(0, start)}${page.slice(end)}`.replace(/\s+/g, ' ')
}

/** What a refused end now names, in the two notes that list its refusals. */
const END_REFUSAL_SENTENCE =
	'a missing --run, a run of another station, a step, round or attempt given at an end'

const SENTENCES: { name: string; text: string; present: boolean }[] = [
	{
		name: "an end names its run, takes its start's step, round and attempt and names none; another station's run is refused",
		text: "an end names its run; it takes its start's step, round and attempt and names none; another station's run is refused",
		present: true,
	},
	{
		name: "the old key sentence (a field it names must be its start's) is gone",
		text: "a field it names must be its start's",
		present: false,
	},
	{
		name: 'the pairing sentence (else with the one open start of its station) is gone',
		text: 'else with the one open start of its station',
		present: false,
	},
	{
		name: 'the retry repeat of the last end of its station is gone',
		text: 'repeats the last end of its station that agrees with it once both are completed from their starts',
		present: false,
	},
	{
		name: 'the end recorded alone (started: null) is gone',
		text: 'else is recorded alone (started: null)',
		present: false,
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

/** What only the page holds: the notes of the other station clauses, and the usage bracket of the end. */
const PAGE_SENTENCES: { name: string; text: string; present: boolean }[] = [
	{
		name: 'the exit codes name an end without --run, or naming step, round or attempt, as a refused field',
		text: 'a field (an end without --run, or naming step, round or attempt)',
		present: true,
	},
	{
		name: 'the exit codes no longer list open starts as a refusal',
		text: 'the lot state, open starts,',
		present: false,
	},
	{
		name: 'the end usage no longer brackets --run',
		text: '[--run <run>]',
		present: false,
	},
	{
		name: 'no text says an end is refused only for a word outside its row',
		text: 'is refused only for a word',
		present: false,
	},
	{
		name: 'no text says an end is recorded alone',
		text: 'recorded alone',
		present: false,
	},
]

describe('the station clause of the command map', () => {
	it.each(SENTENCES)('X1: $name', ({ text, present }) => {
		expect(stationClause().includes(text)).toBe(present)
	})
})

describe('doc/commands/lot.md', () => {
	it.each([...SENTENCES, ...PAGE_SENTENCES])('X1: $name', ({ text, present }) => {
		expect(lotPageText().includes(text)).toBe(present)
	})

	it('X1: the page equals what the command map generates', () => {
		const faults = checkReferencePages({ root: PACKAGE_ROOT }).faults

		expect(faults.filter((fault) => fault.path === LOT_PAGE)).toEqual([])
	})
})

const REFUSAL_NOTES = [
	{
		name: 'the reviewer|fixer|adjudicator round note',
		opening: 'station start reviewer|fixer|adjudicator',
	},
	{
		name: 'the edit station open note',
		opening: 'station start - refused (exit 2, nothing written) while an edit station',
	},
]

describe('the notes that list what an end is refused for', () => {
	it.each(REFUSAL_NOTES)(
		"X1: $name names a missing --run and another station's run",
		({ opening }) => {
			expect(noteOpeningWith(opening).includes(END_REFUSAL_SENTENCE)).toBe(true)
		},
	)
})

const HAND_WRITTEN: { name: string; text: string; present: boolean }[] = [
	{
		name: "the hand-written block says an end names its run with --run, takes its start's step, round and attempt and names none",
		text: "`end` names its run with `--run <run>`; it takes its start's step, round and attempt and names none, and another station's run is refused",
		present: true,
	},
	{
		name: 'the hand-written block no longer says an end pairs with --run',
		text: 'pairs with',
		present: false,
	},
	{
		name: 'the hand-written block no longer says several open starts are refused',
		text: '(several: refused)',
		present: false,
	},
	{
		name: 'the hand-written block no longer says only the station is required for every verb',
		text: 'Nothing but the station is required',
		present: false,
	},
]

describe('the hand-written block of doc/commands/lot.md', () => {
	it.each(HAND_WRITTEN)('X1: $name', ({ text, present }) => {
		expect(handWrittenText().includes(text)).toBe(present)
	})
})
