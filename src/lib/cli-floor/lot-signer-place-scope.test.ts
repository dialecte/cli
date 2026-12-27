/**
 * R23 (SGN-1 step 5): `lot scope --add` runs from the main checkout, beside a `--drop` too (the add decides), and a
 * lot session, a station or an agent label signing it is refused before any place line; a drop alone keeps the signer
 * row, `lot-session` from the workplace.
 */
import { realpathSync } from 'node:fs'

import { landingLotOf } from '../../../test/landing-lot.ts'
import {
	fromMain,
	fromOtherLot,
	fromOutside,
	fromThrowaway,
	fromWorktree,
	mainLine,
	passes,
	refused,
	session,
	workplaceLine,
} from '../../../test/signer-place-lines.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { placeRefusalOf } from './verb-places.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { PlaceRow } from '../../../test/signer-place-lines.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Row = Omit<PlaceRow, 'argv'> & { argv: (name: string, lotFolder: string) => string[] }

const ADD = ['--add', 'src/y.ts']
const DROP = ['--drop', 'src/x.ts']
const BOTH = [...DROP, ...ADD]

type Words = { paths: readonly string[]; signers?: readonly string[] }

/** `lot scope <lot> <paths> [--by <by>]... --reason r`. */
function scopeWith({ paths, signers = [] }: Words) {
	return (name: string) => [
		'scope',
		name,
		...paths,
		...signers.flatMap((by) => ['--by', by]),
		'--reason',
		'r',
	]
}

/** The words of `scopeWith` as a printed line holds them. */
function scopeLine(words: Words) {
	return (name: string) => scopeWith(words)(name).join(' ')
}

/** The guard's main line of an add, the words as typed. */
function addMain(words: Words) {
	return mainLine({ verb: 'scope --add', words: scopeLine(words) })
}

/** The refusal of a session signing an add, every `--by` of the printed line a person's. */
function addSession({ by, paths = ADD }: { by: string; paths?: readonly string[] }) {
	return session({ verb: 'scope', by, line: scopeLine({ paths, signers: ['<person>'] }) })
}

const ADD_ROWS: Row[] = [
	{
		title: 'an add by lot-session from the main checkout',
		argv: scopeWith({ paths: ADD, signers: ['lot-session'] }),
		cwdOf: fromMain,
		expected: addSession({ by: 'lot-session' }),
	},
	{
		title: "an add by lot-session from the lot's worktree",
		argv: scopeWith({ paths: ADD, signers: ['lot-session'] }),
		cwdOf: fromWorktree,
		expected: addSession({ by: 'lot-session' }),
	},
	{
		title: "an add by test-writer from the lot's worktree",
		argv: scopeWith({ paths: ADD, signers: ['test-writer'] }),
		cwdOf: fromWorktree,
		expected: addSession({ by: 'test-writer' }),
	},
	{
		title: "an add by lot-session from another lot's worktree",
		argv: scopeWith({ paths: ADD, signers: ['lot-session'] }),
		cwdOf: fromOtherLot,
		expected: addSession({ by: 'lot-session' }),
	},
	{
		title: 'an add by lot-session, the signer before the lot id, from the main checkout',
		argv: (name) => ['scope', '--by', 'lot-session', name, ...ADD, '--reason', 'r'],
		cwdOf: fromMain,
		expected: session({
			verb: 'scope',
			by: 'lot-session',
			line: (name) => `scope --by <person> ${name} --add src/y.ts --reason r`,
		}),
	},
	{
		title: 'an add by person-a then lot-session from the main checkout',
		argv: scopeWith({ paths: ADD, signers: ['person-a', 'lot-session'] }),
		cwdOf: fromMain,
		expected: session({
			verb: 'scope',
			by: 'lot-session',
			line: scopeLine({ paths: ADD, signers: ['<person>', '<person>'] }),
		}),
	},
	{
		title: "an add by lot-session then person-a from the lot's worktree",
		argv: scopeWith({ paths: ADD, signers: ['lot-session', 'person-a'] }),
		cwdOf: fromWorktree,
		expected: addMain({ paths: ADD, signers: ['lot-session', 'person-a'] }),
	},
	{
		title: "an add by person-a from the lot's worktree",
		argv: scopeWith({ paths: ADD, signers: ['person-a'] }),
		cwdOf: fromWorktree,
		expected: addMain({ paths: ADD, signers: ['person-a'] }),
	},
	{
		title: "an add by orchestrator from the lot's worktree",
		argv: scopeWith({ paths: ADD, signers: ['orchestrator'] }),
		cwdOf: fromWorktree,
		expected: addMain({ paths: ADD, signers: ['orchestrator'] }),
	},
	{
		title: "an add by person-a from another lot's worktree",
		argv: scopeWith({ paths: ADD, signers: ['person-a'] }),
		cwdOf: fromOtherLot,
		expected: addMain({ paths: ADD, signers: ['person-a'] }),
	},
	{
		title: 'an add by person-a from a folder outside git, the lot named by its folder',
		argv: (_name, lotFolder) => scopeWith({ paths: ADD, signers: ['person-a'] })(lotFolder),
		cwdOf: fromOutside,
		expected: addMain({ paths: ADD, signers: ['person-a'] }),
	},
	{
		title: 'an add by michelguerin from the main checkout',
		argv: scopeWith({ paths: ADD, signers: ['michelguerin'] }),
		cwdOf: fromMain,
		expected: passes,
	},
	{
		title: 'an add with no --by from the main checkout',
		argv: scopeWith({ paths: ADD }),
		cwdOf: fromMain,
		expected: passes,
	},
	{
		title: "an add with no --by from the lot's worktree",
		argv: scopeWith({ paths: ADD }),
		cwdOf: fromWorktree,
		expected: addMain({ paths: ADD }),
	},
	{
		title: 'an add with no --by from a folder outside git, the lot named by its folder',
		argv: (_name, lotFolder) => scopeWith({ paths: ADD })(lotFolder),
		cwdOf: fromOutside,
		expected: addMain({ paths: ADD }),
	},
]

const BOTH_ROWS: Row[] = [
	{
		title: 'a drop and an add by lot-session from the main checkout',
		argv: scopeWith({ paths: BOTH, signers: ['lot-session'] }),
		cwdOf: fromMain,
		expected: addSession({ by: 'lot-session', paths: BOTH }),
	},
	{
		title: 'a drop and an add by person-a from the main checkout',
		argv: scopeWith({ paths: BOTH, signers: ['person-a'] }),
		cwdOf: fromMain,
		expected: passes,
	},
	{
		title: "a drop and an add by person-a from the lot's worktree",
		argv: scopeWith({ paths: BOTH, signers: ['person-a'] }),
		cwdOf: fromWorktree,
		expected: addMain({ paths: BOTH, signers: ['person-a'] }),
	},
	{
		title: 'a drop and an add by person-a from a review throwaway',
		argv: scopeWith({ paths: BOTH, signers: ['person-a'] }),
		cwdOf: fromThrowaway,
		expected: addMain({ paths: BOTH, signers: ['person-a'] }),
	},
	{
		title: "a drop and an add by person-a from another lot's worktree",
		argv: scopeWith({ paths: BOTH, signers: ['person-a'] }),
		cwdOf: fromOtherLot,
		expected: addMain({ paths: BOTH, signers: ['person-a'] }),
	},
]

const DROP_ROWS: Row[] = [
	{
		title: "a drop alone by lot-session from the lot's worktree",
		argv: scopeWith({ paths: DROP, signers: ['lot-session'] }),
		cwdOf: fromWorktree,
		expected: passes,
	},
	{
		title: 'a drop alone by lot-session from the main checkout',
		argv: scopeWith({ paths: DROP, signers: ['lot-session'] }),
		cwdOf: fromMain,
		expected: workplaceLine({
			verb: 'scope',
			words: scopeLine({ paths: DROP, signers: ['lot-session'] }),
		}),
	},
	{
		title: 'a drop alone by claude from the main checkout',
		argv: scopeWith({ paths: DROP, signers: ['claude'] }),
		cwdOf: fromMain,
		expected: passes,
	},
	{
		title: "a drop alone by person-a from the lot's worktree",
		argv: scopeWith({ paths: DROP, signers: ['person-a'] }),
		cwdOf: fromWorktree,
		expected: () =>
			refused("lot scope from the main checkout, not the lot's worktree; nothing written"),
	},
]

const ROWS: Row[] = [...ADD_ROWS, ...BOTH_ROWS, ...DROP_ROWS]

describe('placeRefusalOf - lot scope', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$title', ({ argv, cwdOf, expected }) => {
		const lot = landingLotOf()
		const where = {
			name: lot.name,
			main: realpathSync(lot.repository.root),
			worktree: lot.worktree,
		}

		const result = placeRefusalOf({ cwd: cwdOf(lot), argv: argv(lot.name, lot.lotFolder) })

		expect(result).toEqual(expected(where))
	})
})
