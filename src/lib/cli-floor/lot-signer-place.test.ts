/**
 * R21 and R23 (SGN-1 step 5), through the place guard: a form a person or the orchestrator signs, signed by a lot
 * session, a station or an agent label, is refused before any place line; `lot decide fixed` runs from the main checkout;
 * a below-class effort on `lot start` is left to the verb. The `lot scope` cells are in `lot-signer-place-scope.test.ts`.
 */
import { realpathSync } from 'node:fs'

import { landingLotOf } from '../../../test/landing-lot.ts'
import {
	fromMain,
	fromThrowaway,
	fromWorktree,
	mainLine,
	passes,
	refused,
	session,
} from '../../../test/signer-place-lines.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { placeRefusalOf } from './verb-places.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { PlaceRow } from '../../../test/signer-place-lines.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

function approveBy(by: string) {
	return (name: string) => ['approve', name, '--by', by]
}

function verifyBy(by: string) {
	return (name: string) => ['verify', name, '--by', by, '--note', 'n']
}

function overlapBy(by: string) {
	return () => ['start', 'brief.json', '--overlap-ok', '--by', by, '--reason', 'r']
}

/** `decide fixed` with its signer after the round: the words print as typed whether or not the usage names `--by`. */
function fixed(name: string): string[] {
	return ['decide', name, 'R1-1', 'fixed', '1', '--by', 'person-a']
}

const PERSON = '<person>'

const SIGNER_ROWS: PlaceRow[] = [
	{
		title: 'approve by lot-session from the worktree',
		argv: approveBy('lot-session'),
		cwdOf: fromWorktree,
		expected: session({
			verb: 'approve',
			by: 'lot-session',
			line: (name) => `approve ${name} --by ${PERSON}`,
		}),
	},
	{
		title: 'approve --json by claude from the worktree',
		argv: (name) => ['approve', name, '--by', 'claude', '--json'],
		cwdOf: fromWorktree,
		expected: ({ main, name }) =>
			refused(
				JSON.stringify(
					{
						schema: 1,
						error: `lot approve: refused: --by claude is a lot session or a station, which cannot sign this; a person or the orchestrator signs it from the main checkout: cd ${main} && npx --no-install dialecte lot approve ${name} --by ${PERSON} --json`,
						next: null,
					},
					null,
					2,
				),
			),
	},
	{
		title: 'approve by independent-reviewer from the main checkout',
		argv: approveBy('independent-reviewer'),
		cwdOf: fromMain,
		expected: session({
			verb: 'approve',
			by: 'independent-reviewer',
			line: (name) => `approve ${name} --by ${PERSON}`,
		}),
	},
	{
		title: 'verify by implementer from the worktree',
		argv: verifyBy('implementer'),
		cwdOf: fromWorktree,
		expected: session({
			verb: 'verify',
			by: 'implementer',
			line: (name) => `verify ${name} --by ${PERSON} --note n`,
		}),
	},
	{
		title: 'design --approve by claude from the worktree',
		argv: (name) => ['design', name, '--approve', '--by', 'claude'],
		cwdOf: fromWorktree,
		expected: session({
			verb: 'design',
			by: 'claude',
			line: (name) => `design ${name} --approve --by ${PERSON}`,
		}),
	},
	{
		title: 'design --waive by test-writer from a review throwaway',
		argv: (name) => ['design', name, '--waive', '--by', 'test-writer', '--reason', 'r'],
		cwdOf: fromThrowaway,
		expected: session({
			verb: 'design',
			by: 'test-writer',
			line: (name) => `design ${name} --waive --by ${PERSON} --reason r`,
		}),
	},
	{
		title: 'unkeep by lot-session from the worktree',
		argv: (name) => ['unkeep', name, '--by', 'lot-session', '--reason', 'r'],
		cwdOf: fromWorktree,
		expected: session({
			verb: 'unkeep',
			by: 'lot-session',
			line: (name) => `unkeep ${name} --by ${PERSON} --reason r`,
		}),
	},
	{
		title: 'start --overlap-ok by claude from the main checkout',
		argv: overlapBy('claude'),
		cwdOf: fromMain,
		expected: session({
			verb: 'start',
			by: 'claude',
			line: () => `start brief.json --overlap-ok --by ${PERSON} --reason r`,
		}),
	},
	{
		title: 'start --overlap-ok by lot-session from the worktree',
		argv: overlapBy('lot-session'),
		cwdOf: fromWorktree,
		expected: ({ main, worktree }) =>
			refused(
				`lot start: refused: --by lot-session is a lot session or a station, which cannot sign this; a person or the orchestrator signs it from the main checkout: cd ${main} && npx --no-install dialecte lot start ${worktree}/brief.json --overlap-ok --by ${PERSON} --reason r`,
			),
	},
]

const PLACE_ROWS: PlaceRow[] = [
	{ title: 'decide fixed from the main checkout', argv: fixed, cwdOf: fromMain, expected: passes },
	{
		title: 'decide fixed from the worktree',
		argv: fixed,
		cwdOf: fromWorktree,
		expected: mainLine({
			verb: 'decide fixed',
			words: (name) => `decide ${name} R1-1 fixed 1 --by person-a`,
		}),
	},
	{
		title: 'approve by orchestrator from the worktree',
		argv: approveBy('orchestrator'),
		cwdOf: fromWorktree,
		expected: mainLine({ verb: 'approve', words: (name) => `approve ${name} --by orchestrator` }),
	},
	{
		title: 'verify by independent-reviewer from the worktree',
		argv: verifyBy('independent-reviewer'),
		cwdOf: fromWorktree,
		expected: mainLine({
			verb: 'verify',
			words: (name) => `verify ${name} --by independent-reviewer --note n`,
		}),
	},
	{
		title: 'approve by michelguerin from the main checkout',
		argv: approveBy('michelguerin'),
		cwdOf: fromMain,
		expected: passes,
	},
	{
		title: 'start --overlap-ok by michelguerin from the main checkout',
		argv: overlapBy('michelguerin'),
		cwdOf: fromMain,
		expected: passes,
	},
	{
		title: 'start --effort high by claude from the main checkout',
		argv: () => ['start', 'brief.json', '--effort', 'high', '--by', 'claude', '--reason', 'r'],
		cwdOf: fromMain,
		expected: passes,
	},
	{
		title: 'keep by claude from the worktree',
		argv: (name) => ['keep', name, '--by', 'claude', '--reason', 'r'],
		cwdOf: fromWorktree,
		expected: passes,
	},
]

const ROWS: PlaceRow[] = [...SIGNER_ROWS, ...PLACE_ROWS]

describe(
	'placeRefusalOf - the signer first, then the place',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(ROWS)('$title', ({ argv, cwdOf, expected }) => {
			const lot = landingLotOf()
			const where = {
				name: lot.name,
				main: realpathSync(lot.repository.root),
				worktree: lot.worktree,
			}

			const result = placeRefusalOf({ cwd: cwdOf(lot), argv: argv(lot.name) })

			expect(result).toEqual(expected(where))
		})
	},
)
