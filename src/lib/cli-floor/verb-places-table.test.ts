/**
 * The completeness of `VERB_PLACES`: every verb of the command map's `lot` usage has a row, a row names
 * only a verb the map lists, no verb form is listed twice, and a row the guard enforces names a verb `runLot`
 * dispatches (the guard runs there: `accept`, `revised` and `wait` take other paths and stay `anywhere`).
 * @guard
 */
import { LOT_CASE_LIST_VERBS } from '../../commands/lot.constants.ts'
import { COMMAND_MAP } from '../command-map/command-map.constants.ts'
import { verbOf } from '../command-map/command-surface.ts'
import { NAMELESS_VERBS, VERB_PLACES } from './verb-places.constants.ts'

import { describe, expect, it } from 'vitest'

import type { VerbPlaceRow } from './verb-places.types.ts'

const ROWS: readonly VerbPlaceRow[] = VERB_PLACES

/** The verbs of the lot usage lines, each once, in usage order. */
function usageVerbs(): string[] {
	const verbs = COMMAND_MAP.lot.usage.flatMap((line) => verbOf({ name: 'lot', line }) ?? [])
	return [...new Set(verbs)]
}

/** The verbs `runLot` does not dispatch: the case-list verbs (`isCaseListVerb` reads this list) and `wait`. */
const NOT_DISPATCHED_BY_RUN_LOT: readonly string[] = [...LOT_CASE_LIST_VERBS, 'wait']

/** The verbs whose rows the guard enforces: the places that judge a cwd, unless the verb checks itself. */
const GUARDED_VERBS = [
	'approve',
	'close',
	'decide',
	'delta',
	'design',
	'finding',
	'land',
	'prune',
	'review',
	'scope',
	'brief',
	'choice',
	'standard',
	'station',
	'unkeep',
	'answer',
	'verify',
	'renew',
]

describe('VERB_PLACES', () => {
	it('every verb of the lot usage has at least one row', () => {
		const rowVerbs = new Set(ROWS.map((row) => row.verb))

		expect(usageVerbs().filter((verb) => !rowVerbs.has(verb))).toEqual([])
	})

	it('every row names a verb the lot usage lists, for the command lot', () => {
		const verbs = usageVerbs()

		expect({
			rows: ROWS.length > 0,
			stray: ROWS.filter((row) => row.command !== 'lot' || !verbs.includes(row.verb)).map(
				(row) => `${row.command} ${row.verb}`,
			),
		}).toEqual({ rows: true, stray: [] })
	})

	it('the table is not empty and no verb form is listed twice', () => {
		const forms = ROWS.map((row) => `${row.verb} ${row.form ?? ''}`.trim())

		expect({
			rows: ROWS.length > 0,
			duplicates: forms.filter((form, index) => forms.indexOf(form) !== index),
		}).toEqual({
			rows: true,
			duplicates: [],
		})
	})

	it('the rows the guard enforces name exactly the verbs of the guarded set', () => {
		const enforced = [
			...new Set(
				ROWS.filter((row) => row.place !== 'anywhere' && row.checkedBy !== 'verb').map(
					(row) => row.verb,
				),
			),
		].sort()

		expect(enforced).toEqual([...GUARDED_VERBS].sort())
	})

	it('a row the guard enforces names a verb runLot dispatches', () => {
		const misplaced = ROWS.filter(
			(row) =>
				row.place !== 'anywhere' &&
				row.checkedBy !== 'verb' &&
				NOT_DISPATCHED_BY_RUN_LOT.includes(row.verb),
		).map((row) => row.verb)

		expect({ rows: ROWS.length > 0, misplaced }).toEqual({ rows: true, misplaced: [] })
	})

	it('the verbs that name no lot (they act on the cwd lot file) are anywhere, checked by the verb', () => {
		const NAMELESS = ['accept', 'exempt', 'revised', 'gone', 'moved', 'mutation']

		expect(
			NAMELESS.map((verb) =>
				ROWS.filter((row) => row.verb === verb && row.place === 'anywhere').map(
					(row) => row.checkedBy,
				),
			),
		).toEqual(NAMELESS.map(() => expect.arrayContaining(['verb'])))
	})

	it('voided has the rows of gone: --by from the main checkout with the signer route, else anywhere, checked by the verb', () => {
		expect(ROWS.filter((row) => row.verb === 'voided')).toEqual([
			{
				command: 'lot',
				verb: 'voided',
				form: '--by',
				place: 'main',
				checkedBy: 'verb',
				signerRoute: true,
			},
			{ command: 'lot', verb: 'voided', place: 'anywhere', checkedBy: 'verb' },
		])
	})

	it('prime is a plain anywhere row: a reader, run from the worktree or the main checkout', () => {
		expect(ROWS.filter((row) => row.verb === 'prime')).toEqual([
			{ command: 'lot', verb: 'prime', place: 'anywhere' },
		])
	})

	it('session is a plain anywhere row: the starter may be the lane orchestrator or a runner outside the worktree', () => {
		expect(ROWS.filter((row) => row.verb === 'session')).toEqual([
			{ command: 'lot', verb: 'session', place: 'anywhere' },
		])
	})

	it('settings: --repin from the main checkout, checked by the verb with the signer route, the read anywhere', () => {
		expect(ROWS.filter((row) => row.verb === 'settings')).toEqual([
			{
				command: 'lot',
				verb: 'settings',
				form: '--repin',
				place: 'main',
				checkedBy: 'verb',
				signerRoute: true,
			},
			{ command: 'lot', verb: 'settings', place: 'anywhere' },
		])
	})

	it("renew is a plain workplace row: the driving session's own act on its lot", () => {
		expect(ROWS.filter((row) => row.verb === 'renew')).toEqual([
			{ command: 'lot', verb: 'renew', place: 'workplace' },
		])
	})

	it('stats is a plain anywhere row that names no lot: it reads every store', () => {
		expect({
			rows: ROWS.filter((row) => row.verb === 'stats'),
			nameless: NAMELESS_VERBS,
		}).toEqual({
			rows: [{ command: 'lot', verb: 'stats', place: 'anywhere' }],
			nameless: ['prune', 'stats'],
		})
	})
})
