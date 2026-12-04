/**
 * Where each lot verb runs, as the cli says it (design B1.8 step 4): one `places - ` line of the lot help names the
 * place of every verb, and the lot page of the command reference carries a "Where each verb runs" section generated
 * from `VERB_PLACES`, never restated: a table handed to the renderer is the table it prints.
 */
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { VERB_PLACES } from '../cli-floor/verb-places.constants.ts'
import { COMMAND_MAP } from './command-map.constants.ts'
import { renderCommandBlock } from './command-reference.ts'
import { verbOf } from './command-surface.ts'
import { renderCommandSection } from './render-help.ts'
import { renderVerbPlacesSection } from './verb-places-section.ts'

import { describe, expect, it } from 'vitest'

import type { VerbPlace, VerbPlaceRow } from '../cli-floor/verb-places.types.ts'

const PACKAGE_ROOT = resolve(import.meta.dirname, '..', '..', '..')

const ROWS: readonly VerbPlaceRow[] = VERB_PLACES

/** How the help and the page say each place. */
const PLACE_PHRASES: Record<VerbPlace, string> = {
	workplace: "in the lot's worktree",
	main: 'from the main checkout',
	outside: "outside the lot's worktree",
	anywhere: 'anywhere',
	signer: 'where --by says',
}

const SECTION_HEADING = '## Where each verb runs'

/** The verbs of the lot usage, each once. */
function usageVerbs(): string[] {
	return [...new Set(COMMAND_MAP.lot.usage.flatMap((line) => verbOf({ name: 'lot', line }) ?? []))]
}

/** The code span a row is listed by: `lot <verb>` with its form when it has one. */
function spanOf(params: { row: VerbPlaceRow }): string {
	const { row } = params
	return `\`lot ${row.form === undefined ? row.verb : `${row.verb} ${row.form}`}\``
}

describe('the places line of lot --help', () => {
	const PREFIX = 'places - '

	/** The note, and its segments `<verb>: <phrases>` split on `; `. */
	function segmentsOf(): Record<string, string> {
		const notes = (COMMAND_MAP.lot.notes ?? []).filter((note) => note.startsWith(PREFIX))
		return Object.fromEntries(
			notes.flatMap((note) =>
				note
					.slice(PREFIX.length)
					.split('; ')
					.map((segment) => [segment.slice(0, segment.indexOf(': ')), segment] as const),
			),
		)
	}

	it('the lot map holds exactly one places note, printed by lot --help', () => {
		const notes = (COMMAND_MAP.lot.notes ?? []).filter((note) => note.startsWith(PREFIX))

		expect({
			notes: notes.length,
			printed: renderCommandSection({ name: 'lot', entry: COMMAND_MAP.lot }).includes(PREFIX),
		}).toEqual({ notes: 1, printed: true })
	})

	it('every verb of the lot usage has a segment naming each place of its rows', () => {
		const segments = segmentsOf()

		expect(
			usageVerbs().map((verb) => ({
				verb,
				missing: ROWS.filter((row) => row.verb === verb)
					.map((row) => PLACE_PHRASES[row.place])
					.filter((phrase) => !(segments[verb] ?? '').includes(phrase)),
			})),
		).toEqual(usageVerbs().map((verb) => ({ verb, missing: [] })))
	})

	it('a verb with several places pairs each form with its place: the clause of a place names the forms that run there', () => {
		const segments = segmentsOf()
		const misplaced = usageVerbs().flatMap((verb) => {
			const rows = ROWS.filter((row) => row.verb === verb)
			if (new Set(rows.map((row) => row.place)).size < 2) return []
			const clauses = (segments[verb] ?? '').slice(`${verb}: `.length).split(', ')
			return rows
				.filter(
					(row) =>
						!clauses.some(
							(clause) =>
								clause.includes(PLACE_PHRASES[row.place]) &&
								(row.form === undefined || clause.includes(row.form)),
						),
				)
				.map((row) => `${verb} ${row.form ?? ''}`.trim())
		})

		expect({ segments: Object.keys(segments).length > 0, misplaced }).toEqual({
			segments: true,
			misplaced: [],
		})
	})

	it('a verb with one place says only that place', () => {
		const segments = segmentsOf()

		expect(segments.land).toBe(`land: ${PLACE_PHRASES.workplace}`)
		expect(segments.recap).toBe(`recap: ${PLACE_PHRASES.anywhere}`)
	})
})

describe('renderVerbPlacesSection', () => {
	/** The lines of the section for `rows`. */
	function linesOf(params: { rows: readonly VerbPlaceRow[] }): string[] {
		return renderVerbPlacesSection(params).split('\n')
	}

	/** How many lines list the row: its code span and its place's phrase. */
	function listedCount(params: { lines: string[]; row: VerbPlaceRow }): number {
		const { lines, row } = params
		return lines.filter(
			(line) => line.includes(spanOf({ row })) && line.includes(PLACE_PHRASES[row.place]),
		).length
	}

	it('the heading, then one row per verb form of the rows it is given: the form in the code span, the place as the help says it', () => {
		const rows: VerbPlaceRow[] = [
			{ command: 'lot', verb: 'wait', place: 'anywhere' },
			{ command: 'lot', verb: 'close', form: '--feature', place: 'main' },
			{ command: 'lot', verb: 'finding', place: 'workplace' },
			{ command: 'lot', verb: 'unkeep', place: 'outside' },
			{ command: 'lot', verb: 'scope', place: 'signer' },
		]

		const lines = linesOf({ rows })

		expect({
			heading: lines[0],
			rows: rows.map((row) => listedCount({ lines, row })),
			others: lines.filter((line) => line.includes('`lot station')).length,
		}).toEqual({ heading: SECTION_HEADING, rows: [1, 1, 1, 1, 1], others: 0 })
	})

	it('the whole table -> one row for each of the VERB_PLACES rows, in the order of the table', () => {
		const lines = linesOf({ rows: ROWS })

		expect({
			rows: ROWS.length > 0,
			missing: ROWS.filter((row) => listedCount({ lines, row }) === 0).map((row) =>
				spanOf({ row }),
			),
			inOrder: isTableOrder({ lines }),
		}).toEqual({ rows: true, missing: [], inOrder: true })
	})
})

/** Whether the rows of the table are listed in the order of `ROWS`: each row's first line after the previous one's. */
function isTableOrder(params: { lines: string[] }): boolean {
	const { lines } = params
	const indexes = ROWS.map((row) =>
		lines.findIndex(
			(line) => line.includes(spanOf({ row })) && line.includes(PLACE_PHRASES[row.place]),
		),
	)
	return indexes.every(
		(index, position) => index >= 0 && (position === 0 || index > indexes[position - 1]),
	)
}

describe('the lot page of the command reference', () => {
	it("the lot block ends with the section generated from VERB_PLACES, and no other command's block has it", () => {
		const lot = renderCommandBlock({ name: 'lot', entry: COMMAND_MAP.lot })
		const gate = renderCommandBlock({ name: 'gate', entry: COMMAND_MAP.gate })

		expect({
			lot: lot.endsWith(`\n${renderVerbPlacesSection({ rows: ROWS })}`),
			gate: gate.includes(SECTION_HEADING),
		}).toEqual({ lot: true, gate: false })
	})

	it('the committed doc/commands/lot.md holds the heading once and each VERB_PLACES row once, in table order (read by lines: oxfmt pads the table)', () => {
		const lines = readFileSync(join(PACKAGE_ROOT, 'doc', 'commands', 'lot.md'), 'utf8').split('\n')

		expect({
			headings: lines.filter((line) => line === SECTION_HEADING).length,
			listed: ROWS.map(
				(row) =>
					lines.filter(
						(line) => line.includes(spanOf({ row })) && line.includes(PLACE_PHRASES[row.place]),
					).length,
			),
			inOrder: isTableOrder({ lines }),
		}).toEqual({ headings: 1, listed: ROWS.map(() => 1), inOrder: true })
	})
})

describe('the changelog fragment of the verb places', () => {
	function fragment(): string {
		try {
			return readFileSync(join(PACKAGE_ROOT, 'changes', 'verb-places.md'), 'utf8')
		} catch {
			return ''
		}
	}

	it('changes/verb-places.md opens with ### Changed and carries a breaking item', () => {
		const text = fragment()

		expect({
			heading: text.split('\n')[0],
			breaking: /^- (?:\*\*Breaking\b|Breaking(?: \([^)]*\))?:)/im.test(text),
		}).toEqual({ heading: '### Changed', breaking: true })
	})
})
