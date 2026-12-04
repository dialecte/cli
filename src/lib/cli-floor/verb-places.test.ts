/**
 * The place of every lot verb form and the guard that refuses a verb run from the wrong place (design B1.1, B1.2): the
 * row the words select, and for each place the refusal or its absence, from the lot's worktree, a review throwaway, the
 * main checkout, a clone, another lot's worktree and a folder outside git.
 */
import { mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

import { writeStoreLot } from '../../../test/brief-workspace.ts'
import { addLandingLot, addRoundOf, landingLotOf } from '../../../test/landing-lot.ts'
import { createStationLot } from '../../../test/lot-station-workspace.ts'
import { linkLot } from '../../../test/lot-stores.ts'
import { addVerifyThrowaway, rehearsalCloneOf } from '../../../test/scope-guard-lot.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { shellWord } from '../shell-quote.ts'
import { appendStoreList } from '../store/store-list.ts'
import { placeRefusalOf, verbPlaceOf } from './verb-places.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../../test/landing-lot.types.ts'
import type { VerbPlace, VerbPlaceRow } from './verb-places.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The words of a case that name the lot: the lot word is written `<lot>`. */
const LOT_WORD = '<lot>'

/** The fields of a row a case pins: its command, verb, place and the two marks. */
function summaryOf(params: { row: VerbPlaceRow | undefined }) {
	const { row } = params
	return {
		command: row?.command,
		verb: row?.verb,
		place: row?.place,
		checkedBy: row?.checkedBy,
		signerRoute: row?.signerRoute,
	}
}

describe('verbPlaceOf', () => {
	type Row = {
		argv: string[]
		place: VerbPlace
		checkedBy?: 'verb'
		signerRoute?: true
	}

	const ROWS: Row[] = [
		{ argv: ['station', LOT_WORD, 'start', 'test-writer'], place: 'workplace' },
		{ argv: ['station', LOT_WORD, 'end', 'test-writer', '--run', 'r1'], place: 'workplace' },
		{ argv: ['station', LOT_WORD, '--from', 'events.json'], place: 'workplace' },
		{
			argv: ['finding', LOT_WORD, '--round', '1', '--severity', 'nit', '--at', 'a.ts:1', 'text'],
			place: 'workplace',
		},
		{ argv: ['standard', LOT_WORD, 'consulted', 'note'], place: 'workplace' },
		{ argv: ['decide', LOT_WORD, 'R1-1', 'open'], place: 'workplace' },
		{ argv: ['decide', LOT_WORD, 'R1-1', 'fix-to-verify'], place: 'workplace' },
		{ argv: ['decide', LOT_WORD, 'R1-1', 'fixed', '1'], place: 'workplace' },
		{ argv: ['decide', LOT_WORD, 'R1-1', 'accepted', 'reason'], place: 'main' },
		{ argv: ['decide', LOT_WORD, 'R1-1', 'logged', 'where'], place: 'main' },
		{ argv: ['delta', LOT_WORD, '--round', '2', '--worktree'], place: 'workplace' },
		{ argv: ['delta', LOT_WORD, '--round', '2'], place: 'anywhere' },
		{ argv: ['review', LOT_WORD, '--comments', '--round', '1'], place: 'workplace' },
		{ argv: ['review', LOT_WORD, '--no-open'], place: 'anywhere' },
		{ argv: ['land', LOT_WORD], place: 'workplace' },
		{ argv: ['approve', LOT_WORD, '--by', 'person-a'], place: 'main' },
		{ argv: ['verify', LOT_WORD, '--by', 'person-a', '--note', 'n'], place: 'main' },
		{ argv: ['close', LOT_WORD], place: 'main' },
		{ argv: ['close', '--feature', 'branch'], place: 'main' },
		{ argv: ['prune'], place: 'main' },
		{ argv: ['prune', '--all', '--yes'], place: 'main' },
		{
			argv: [
				'snapshot',
				LOT_WORD,
				'--round',
				'1',
				'--beyond-cap',
				'--by',
				'person-a',
				'--reason',
				'r',
			],
			place: 'main',
			checkedBy: 'verb',
			signerRoute: true,
		},
		{ argv: ['snapshot', LOT_WORD, '--round', '1'], place: 'anywhere' },
		{
			argv: ['accept', 'a.test.ts::case', 'reason', '--by', 'person-a', '--lot', LOT_WORD],
			place: 'main',
			checkedBy: 'verb',
			signerRoute: true,
		},
		{ argv: ['accept', 'a.test.ts::case', 'reason'], place: 'anywhere', checkedBy: 'verb' },
		{ argv: ['accept', '--remove', 'a.test.ts::case'], place: 'anywhere', checkedBy: 'verb' },
		{ argv: ['exempt', 'reason'], place: 'anywhere', checkedBy: 'verb' },
		{ argv: ['revised', 'a.test.ts', 'reason'], place: 'anywhere', checkedBy: 'verb' },
		{ argv: ['gone', 'a.test.ts', 'reason'], place: 'anywhere', checkedBy: 'verb' },
		{
			argv: ['moved', 'a.test.ts::a', 'a.test.ts::b', 'reason'],
			place: 'anywhere',
			checkedBy: 'verb',
		},
		{ argv: ['mutation', 'off'], place: 'anywhere', checkedBy: 'verb' },
		{ argv: ['risk', LOT_WORD], place: 'anywhere' },
		{
			argv: ['risk', LOT_WORD, '--effort', 'high', '--by', 'person-a'],
			place: 'anywhere',
			checkedBy: 'verb',
		},
		{ argv: ['design', LOT_WORD, '--approve', '--by', 'person-a'], place: 'outside' },
		{
			argv: ['design', LOT_WORD, '--waive', '--by', 'person-a', '--reason', 'r'],
			place: 'outside',
		},
		{ argv: ['design', LOT_WORD, '--from', 'design.md'], place: 'anywhere' },
		{ argv: ['design', LOT_WORD, '--from-plan'], place: 'anywhere' },
		{ argv: ['design', LOT_WORD], place: 'anywhere' },
		{ argv: ['unkeep', LOT_WORD, '--by', 'person-a', '--reason', 'r'], place: 'outside' },
		{ argv: ['answer', LOT_WORD, 'q1', 'fix'], place: 'outside' },
		{
			argv: ['scope', LOT_WORD, '--add', 'src/y.ts', '--by', 'person-a', '--reason', 'r'],
			place: 'signer',
		},
		{
			argv: ['brief', LOT_WORD, '--from', 'brief.json', '--by', 'person-a', '--reason', 'r'],
			place: 'signer',
		},
		{ argv: ['choice', LOT_WORD, '--by', 'person-a', 'decision'], place: 'signer' },
		{ argv: ['start', 'brief.json'], place: 'anywhere' },
		{ argv: ['stop', LOT_WORD, '--reason', 'r'], place: 'anywhere' },
		{ argv: ['keep', LOT_WORD, '--by', 'person-a', '--reason', 'r'], place: 'anywhere' },
		{ argv: ['describe', LOT_WORD, '--print'], place: 'anywhere' },
		{ argv: ['recap', LOT_WORD], place: 'anywhere' },
		{ argv: ['status', LOT_WORD], place: 'anywhere' },
		{ argv: ['report', LOT_WORD], place: 'anywhere' },
		{ argv: ['result', LOT_WORD], place: 'anywhere' },
		{ argv: ['wait', LOT_WORD], place: 'anywhere' },
		{ argv: ['forecast', LOT_WORD], place: 'anywhere' },
		{ argv: ['export', LOT_WORD, 'out'], place: 'anywhere' },
	]

	for (const { argv, ...expected } of ROWS)
		it(`lot ${argv.join(' ')} -> ${expected.place}${expected.checkedBy ? ', checked by the verb' : ''}`, () => {
			expect(summaryOf({ row: verbPlaceOf({ argv }) })).toEqual({
				command: 'lot',
				verb: argv[0],
				...expected,
			})
		})

	const NO_ROW: string[][] = [[], ['frobnicate'], ['--json']]

	for (const argv of NO_ROW)
		it(`lot ${argv.join(' ') || '(no verb)'} -> no row`, () => {
			expect(verbPlaceOf({ argv })).toBeUndefined()
		})
})

/** Where a case runs from, around the lot. */
type Place = 'worktree' | 'round' | 'verify' | 'other-worktree' | 'main' | 'clone' | 'outside'

/** The real path of `place` for the lot. */
function placeOf(params: { lot: LandingLot; place: Place }): string {
	const { lot, place } = params
	if (place === 'worktree') return lot.worktree
	if (place === 'round') return addRoundOf({ lot, round: 1 })
	if (place === 'verify') return addVerifyThrowaway(lot)
	if (place === 'other-worktree')
		return addLandingLot({ lot, name: '0002-repo-y', branch: 'feat/y' }).worktree
	if (place === 'main') return realpathSync(lot.repository.root)
	if (place === 'clone') return rehearsalCloneOf({ root: lot.worktree, branch: lot.branch })
	return realpathSync(temporaryFolder('dialecte-place-outside-'))
}

/** The argv of a case with the lot word replaced by the lot's name (or its folder, as a case asks). */
function argvOf(params: { argv: readonly string[]; lot: string }): string[] {
	return params.argv.map((word) => (word === LOT_WORD ? params.lot : word))
}

/** The `<words>` of a refusal's cd line: each word as a shell reads it, the lot word by its full name. */
function wordsOf(params: { argv: readonly string[]; name: string }): string {
	return params.argv.map((word) => shellWord(word === LOT_WORD ? params.name : word)).join(' ')
}

/** What the guard answers: exit 2, the one line (or its JSON), nothing else. */
function refused(params: { line: string; json?: boolean }) {
	return {
		exitCode: 2,
		output: params.json ? JSON.stringify({ error: params.line, next: null }, null, 2) : params.line,
	}
}

describe('placeRefusalOf: workplace verbs', { timeout: STORE_CASE_TIMEOUT }, () => {
	const ARGV = ['station', LOT_WORD, 'start', 'test-writer', '--step', '1']

	/** The refusal of a workplace verb run from a place that is not the lot's workplace. */
	function workplaceLine(params: {
		lot: LandingLot
		verb?: string
		argv?: readonly string[]
	}): string {
		const argv = params.argv ?? ARGV
		return `lot ${params.verb ?? argv[0]} writes into lot ${params.lot.name}: run it in its worktree: cd ${params.lot.worktree} && npx --no-install dialecte lot ${wordsOf({ argv, name: params.lot.name })}`
	}

	const REFUSED_FROM: Place[] = ['main', 'other-worktree', 'outside']
	const PASSING_FROM: Place[] = ['worktree', 'round', 'verify']

	for (const place of REFUSED_FROM)
		it(`lot station start from the ${place} -> refused, the line names the lot's worktree`, () => {
			const lot = landingLotOf()
			const cwd = placeOf({ lot, place })
			// outside git no store holds the lot: it is named by its folder (the line still names the full name)
			const word = place === 'outside' ? lot.lotFolder : lot.name

			expect(placeRefusalOf({ cwd, argv: argvOf({ argv: ARGV, lot: word }) })).toEqual(
				refused({ line: workplaceLine({ lot }) }),
			)
		})

	for (const place of PASSING_FROM)
		it(`lot station start from the ${place} -> no refusal`, () => {
			const lot = landingLotOf()
			const cwd = placeOf({ lot, place })

			expect(placeRefusalOf({ cwd, argv: argvOf({ argv: ARGV, lot: lot.name }) })).toBeUndefined()
		})

	it('lot station start from the main checkout, the lot named by its folder -> the line names the lot by its full name', () => {
		const lot = landingLotOf()
		const cwd = placeOf({ lot, place: 'main' })

		expect(placeRefusalOf({ cwd, argv: argvOf({ argv: ARGV, lot: lot.lotFolder }) })).toEqual(
			refused({ line: workplaceLine({ lot }) }),
		)
	})

	it('lot station start from the main checkout, the lot named by a relative folder -> the line names the lot by its full name', () => {
		const lot = landingLotOf()
		const cwd = placeOf({ lot, place: 'main' })
		const word = relative(cwd, lot.lotFolder)

		expect(placeRefusalOf({ cwd, argv: argvOf({ argv: ARGV, lot: word }) })).toEqual(
			refused({ line: workplaceLine({ lot }) }),
		)
	})

	it("lot finding from the main checkout -> the verb's own words after the cd, the finding text with a space quoted", () => {
		const lot = landingLotOf()
		const cwd = placeOf({ lot, place: 'main' })
		const argv = [
			'finding',
			LOT_WORD,
			'--round',
			'1',
			'--severity',
			'nit',
			'--at',
			'a.ts:1',
			'two words',
		]

		expect(placeRefusalOf({ cwd, argv: argvOf({ argv, lot: lot.name }) })).toEqual(
			refused({ line: workplaceLine({ lot, argv }) }),
		)
		expect(workplaceLine({ lot, argv })).toContain("'two words'")
	})

	it('lot land from the main checkout -> refused, lot land runs in the lot worktree', () => {
		const lot = landingLotOf()
		const cwd = placeOf({ lot, place: 'main' })

		expect(placeRefusalOf({ cwd, argv: ['land', lot.name] })).toEqual(
			refused({ line: workplaceLine({ lot, argv: ['land', LOT_WORD] }) }),
		)
	})

	it("the identity names the repository as the lot's worktree, run from that repository -> no refusal", () => {
		const lot = createStationLot({ repositoryIsWorktree: true })

		expect(
			placeRefusalOf({ cwd: lot.cwd, argv: argvOf({ argv: ARGV, lot: lot.name }) }),
		).toBeUndefined()
	})

	it("the lot's worktree is gone, run from its repository -> refused: nothing to run it in", () => {
		const lot = createStationLot()

		expect(placeRefusalOf({ cwd: lot.cwd, argv: argvOf({ argv: ARGV, lot: lot.name }) })).toEqual(
			refused({
				line: `lot station writes into lot ${lot.name}, whose worktree ${lot.worktree} is gone: nothing to run it in`,
			}),
		)
	})

	it("the lot's worktree folder exists with no .git entry, run from its repository -> refused: it is no work tree, gone", () => {
		const lot = createStationLot()
		mkdirSync(lot.worktree, { recursive: true })

		expect(placeRefusalOf({ cwd: lot.cwd, argv: argvOf({ argv: ARGV, lot: lot.name }) })).toEqual(
			refused({
				line: `lot station writes into lot ${lot.name}, whose worktree ${lot.worktree} is gone: nothing to run it in`,
			}),
		)
	})

	it('a simulated lot has no workplace, run from its repository -> no refusal', () => {
		const lot = createStationLot({ simulated: true })

		expect(
			placeRefusalOf({ cwd: lot.cwd, argv: argvOf({ argv: ARGV, lot: lot.name }) }),
		).toBeUndefined()
	})
})

describe('placeRefusalOf: main verbs', { timeout: STORE_CASE_TIMEOUT }, () => {
	/** The refusal of a main verb run from a place that is not the main checkout. */
	function mainLine(params: { lot: LandingLot; verb: string; argv: readonly string[] }): string {
		return `lot ${params.verb} runs from the main checkout of lot ${params.lot.name}'s repository: cd ${realpathSync(params.lot.repository.root)} && npx --no-install dialecte lot ${wordsOf({ argv: params.argv, name: params.lot.name })}`
	}

	const APPROVE = ['approve', LOT_WORD, '--by', 'person-a']
	const ACCEPTED = ['decide', LOT_WORD, 'R1-1', 'accepted', 'two words']
	const CLOSE = ['close', LOT_WORD]

	const ROWS: { title: string; argv: string[]; verb: string }[] = [
		{ title: 'lot approve', argv: APPROVE, verb: 'approve' },
		{
			title: 'lot decide accepted, a reason with a space',
			argv: ACCEPTED,
			verb: 'decide accepted',
		},
		{ title: 'lot close', argv: CLOSE, verb: 'close' },
	]
	const REFUSED_FROM: Place[] = [
		'worktree',
		'round',
		'verify',
		'other-worktree',
		'clone',
		'outside',
	]

	for (const row of ROWS)
		for (const place of REFUSED_FROM)
			it(`${row.title} from the ${place} -> refused, the line names the main checkout`, () => {
				const lot = landingLotOf()
				const cwd = placeOf({ lot, place })
				// a clone and a folder outside git name the lot by its folder: no store of their own holds it
				const word = place === 'clone' || place === 'outside' ? lot.lotFolder : lot.name

				expect(placeRefusalOf({ cwd, argv: argvOf({ argv: row.argv, lot: word }) })).toEqual(
					refused({ line: mainLine({ lot, verb: row.verb, argv: row.argv }) }),
				)
			})

	for (const row of ROWS)
		it(`${row.title} from the main checkout -> no refusal`, () => {
			const lot = landingLotOf()
			const cwd = placeOf({ lot, place: 'main' })

			expect(
				placeRefusalOf({ cwd, argv: argvOf({ argv: row.argv, lot: lot.name }) }),
			).toBeUndefined()
		})

	it("lot approve .dialecte/lot from the lot's worktree -> refused, the line names the lot by its full name", () => {
		const lot = landingLotOf()
		linkLot({ worktree: lot.worktree, lotFolder: lot.lotFolder })

		expect(
			placeRefusalOf({ cwd: lot.worktree, argv: ['approve', '.dialecte/lot', '--by', 'person-a'] }),
		).toEqual(refused({ line: mainLine({ lot, verb: 'approve', argv: APPROVE }) }))
	})

	it('lot approve --json from the lot worktree -> the refusal as { error, next: null }', () => {
		const lot = landingLotOf()
		const argv = [...APPROVE, '--json']

		expect(placeRefusalOf({ cwd: lot.worktree, argv: argvOf({ argv, lot: lot.name }) })).toEqual(
			refused({ line: mainLine({ lot, verb: 'approve', argv }), json: true }),
		)
	})

	it('lot decide fixed from the main checkout -> refused: that form writes in the worktree', () => {
		const lot = landingLotOf()
		const cwd = placeOf({ lot, place: 'main' })

		expect(placeRefusalOf({ cwd, argv: ['decide', lot.name, 'R1-1', 'fixed', '1'] })).toEqual(
			refused({
				line: `lot decide fixed writes into lot ${lot.name}: run it in its worktree: cd ${lot.worktree} && npx --no-install dialecte lot decide ${lot.name} R1-1 fixed 1`,
			}),
		)
	})

	it('lot snapshot --beyond-cap and lot accept --by are the verb own checks: no place refusal from the worktree', () => {
		const lot = landingLotOf()
		const beyond = [
			'snapshot',
			lot.name,
			'--round',
			'1',
			'--beyond-cap',
			'--by',
			'person-a',
			'--reason',
			'r',
		]
		const accept = ['accept', 'a.test.ts::case', 'reason', '--by', 'person-a', '--lot', lot.name]

		expect([
			placeRefusalOf({ cwd: lot.worktree, argv: beyond }),
			placeRefusalOf({ cwd: lot.worktree, argv: accept }),
		]).toEqual([undefined, undefined])
	})

	it('lot risk --effort from the worktree and lot start, lot keep from the main checkout and the worktree -> no refusal', () => {
		const lot = landingLotOf()
		const main = placeOf({ lot, place: 'main' })
		const risk = ['risk', lot.name, '--effort', 'high', '--by', 'person-a']
		const keep = ['keep', lot.name, '--by', 'person-a', '--reason', 'r']

		expect([
			placeRefusalOf({ cwd: lot.worktree, argv: risk }),
			placeRefusalOf({ cwd: lot.worktree, argv: keep }),
			placeRefusalOf({ cwd: main, argv: keep }),
		]).toEqual([undefined, undefined, undefined])
	})
})

describe('placeRefusalOf: main verbs that name no lot', { timeout: STORE_CASE_TIMEOUT }, () => {
	/** The refusal of a verb with no lot word run from a place that is not the main checkout. */
	function noLotLine(params: { main: string; verb: string; argv: readonly string[] }): string {
		return `lot ${params.verb} runs from the main checkout: cd ${params.main} && npx --no-install dialecte lot ${params.argv.map(shellWord).join(' ')}`
	}

	const FEATURE = ['close', '--feature', 'branch']
	const PRUNE = ['prune']

	it('lot close --feature from a linked worktree -> refused with the cd line to the main checkout', () => {
		const lot = landingLotOf()

		expect(placeRefusalOf({ cwd: lot.worktree, argv: FEATURE })).toEqual(
			refused({
				line: noLotLine({
					main: realpathSync(lot.repository.root),
					verb: 'close --feature',
					argv: FEATURE,
				}),
			}),
		)
	})

	it('lot prune from a linked worktree -> refused with the cd line to the main checkout', () => {
		const lot = landingLotOf()

		expect(placeRefusalOf({ cwd: lot.worktree, argv: PRUNE })).toEqual(
			refused({
				line: noLotLine({ main: realpathSync(lot.repository.root), verb: 'prune', argv: PRUNE }),
			}),
		)
	})

	it('lot close --feature and lot prune from the main checkout -> no refusal', () => {
		const lot = landingLotOf()
		const cwd = realpathSync(lot.repository.root)

		expect([placeRefusalOf({ cwd, argv: FEATURE }), placeRefusalOf({ cwd, argv: PRUNE })]).toEqual([
			undefined,
			undefined,
		])
	})

	it('lot close --feature outside git, the feature lots all in one repository -> refused with the cd line to its main checkout', () => {
		const lot = landingLotOf()
		appendStoreList({ store: lot.workspace.store })
		const cwd = placeOf({ lot, place: 'outside' })

		expect(placeRefusalOf({ cwd, argv: FEATURE })).toEqual(
			refused({
				line: noLotLine({
					main: realpathSync(lot.repository.root),
					verb: 'close --feature',
					argv: FEATURE,
				}),
			}),
		)
	})

	it('lot close --feature outside git, a feature with no lot -> no refusal: the verb answers', () => {
		const lot = landingLotOf()
		appendStoreList({ store: lot.workspace.store })
		const cwd = placeOf({ lot, place: 'outside' })

		expect(placeRefusalOf({ cwd, argv: ['close', '--feature', 'no-such-feature'] })).toBeUndefined()
	})

	it('lot close --feature outside git, the feature lots in two repositories -> no refusal: the verb answers', () => {
		const lot = landingLotOf()
		writeStoreLot({
			workspace: lot.workspace,
			name: '0002-repo-elsewhere',
			scope: ['src/'],
			repository: join(lot.workspace.workspace, 'elsewhere'),
		})
		appendStoreList({ store: lot.workspace.store })
		const cwd = placeOf({ lot, place: 'outside' })

		expect(placeRefusalOf({ cwd, argv: FEATURE })).toBeUndefined()
	})

	it('a bare lot prune outside git -> no refusal: it names no repository', () => {
		const lot = landingLotOf()
		const cwd = placeOf({ lot, place: 'outside' })

		expect(placeRefusalOf({ cwd, argv: PRUNE })).toBeUndefined()
	})
})

describe('placeRefusalOf: outside and signer verbs', { timeout: STORE_CASE_TIMEOUT }, () => {
	/** Today's refusal of a verb that releases what a person decided, run from the lot's own workplace. */
	function outsideLine(params: { command: string }): string {
		return `${params.command} from the main checkout, not the lot's worktree; nothing written`
	}

	const OUTSIDE_ROWS: { command: string; argv: string[] }[] = [
		{ command: 'lot design: approve', argv: ['design', LOT_WORD, '--approve', '--by', 'person-a'] },
		{
			command: 'lot design: waive',
			argv: ['design', LOT_WORD, '--waive', '--by', 'person-a', '--reason', 'r'],
		},
		{ command: 'lot unkeep', argv: ['unkeep', LOT_WORD, '--by', 'person-a', '--reason', 'r'] },
		{ command: 'lot answer', argv: ['answer', LOT_WORD, 'q1', 'fix'] },
	]
	const WORKPLACES: Place[] = ['worktree', 'round', 'verify']

	for (const row of OUTSIDE_ROWS)
		for (const place of WORKPLACES)
			it(`${row.command} from the ${place} -> today's text, byte for byte`, () => {
				const lot = landingLotOf()
				const cwd = placeOf({ lot, place })

				expect(placeRefusalOf({ cwd, argv: argvOf({ argv: row.argv, lot: lot.name }) })).toEqual(
					refused({ line: outsideLine({ command: row.command }) }),
				)
			})

	for (const row of OUTSIDE_ROWS)
		for (const place of ['main', 'other-worktree', 'outside'] as const)
			it(`${row.command} from the ${place} -> no refusal`, () => {
				const lot = landingLotOf()
				const cwd = placeOf({ lot, place })

				expect(
					placeRefusalOf({ cwd, argv: argvOf({ argv: row.argv, lot: lot.lotFolder }) }),
				).toBeUndefined()
			})

	const SCOPE = ['scope', LOT_WORD, '--add', 'src/y.ts', '--by', 'BY', '--reason', 'r']

	function scopeOf(params: { by: string }): string[] {
		return SCOPE.map((word) => (word === 'BY' ? params.by : word))
	}

	it('lot scope --by lot-session from the main checkout -> the workplace line', () => {
		const lot = landingLotOf()
		const argv = scopeOf({ by: 'lot-session' })
		const cwd = placeOf({ lot, place: 'main' })

		expect(placeRefusalOf({ cwd, argv: argvOf({ argv, lot: lot.name }) })).toEqual(
			refused({
				line: `lot scope writes into lot ${lot.name}: run it in its worktree: cd ${lot.worktree} && npx --no-install dialecte lot ${wordsOf({ argv, name: lot.name })}`,
			}),
		)
	})

	for (const by of ['orchestrator', 'person-a'])
		it(`lot scope --by ${by} from the lot worktree -> the outside text`, () => {
			const lot = landingLotOf()
			const argv = scopeOf({ by })

			expect(placeRefusalOf({ cwd: lot.worktree, argv: argvOf({ argv, lot: lot.name }) })).toEqual(
				refused({ line: outsideLine({ command: 'lot scope' }) }),
			)
		})

	it('lot scope --by person-a from a folder outside git -> no refusal', () => {
		const lot = landingLotOf()
		const argv = scopeOf({ by: 'person-a' })
		const cwd = placeOf({ lot, place: 'outside' })

		expect(placeRefusalOf({ cwd, argv: argvOf({ argv, lot: lot.lotFolder }) })).toBeUndefined()
	})

	it('scope, brief and choice with no --by, from the main checkout, the worktree and a folder outside git -> no refusal: the verb requires --by and answers its usage first', () => {
		const lot = landingLotOf()
		const rows = [
			['scope', LOT_WORD, '--add', 'src/y.ts', '--reason', 'r'],
			['brief', LOT_WORD, '--from', 'brief.json', '--reason', 'r'],
			['choice', LOT_WORD, 'decision'],
		]
		const places: Place[] = ['main', 'worktree', 'outside']

		expect(
			rows.flatMap((argv) =>
				places.map((place) =>
					placeRefusalOf({
						cwd: placeOf({ lot, place }),
						// outside git no store holds the lot: it is named by its folder, so the guard can resolve it
						argv: argvOf({ argv, lot: place === 'outside' ? lot.lotFolder : lot.name }),
					}),
				),
			),
		).toEqual(rows.flatMap(() => places.map(() => undefined)))
	})

	it("lot choice --by person-a, the identity naming the repository as the lot's worktree, run from that repository -> no refusal", () => {
		const lot = createStationLot({ repositoryIsWorktree: true })

		expect(
			placeRefusalOf({ cwd: lot.cwd, argv: ['choice', lot.name, '--by', 'person-a', 'decision'] }),
		).toBeUndefined()
	})

	it('lot choice --by person-a and lot answer of a simulated lot, run from its repository -> no refusal: outside reads the workplace alone', () => {
		const lot = createStationLot({ simulated: true })

		expect([
			placeRefusalOf({ cwd: lot.cwd, argv: ['choice', lot.name, '--by', 'person-a', 'decision'] }),
			placeRefusalOf({ cwd: lot.cwd, argv: ['answer', lot.name, 'q1', 'fix'] }),
		]).toEqual([undefined, undefined])
	})

	it("lot answer, the identity naming the repository as the lot's worktree, run from that repository -> no refusal", () => {
		const lot = createStationLot({ repositoryIsWorktree: true })

		expect(
			placeRefusalOf({ cwd: lot.cwd, argv: ['answer', lot.name, 'q1', 'fix'] }),
		).toBeUndefined()
	})
})

/** A hand-over folder of the lot: its records, outside every store, so no lot id or folder word resolves to a store lot. */
function handoverFolderOf(params: { lot: LandingLot }): string {
	const folder = join(temporaryFolder('dialecte-handover-folder-'), params.lot.name)
	mkdirSync(folder, { recursive: true })
	for (const name of ['decisions.md', 'findings-ledger.md', 'lots.json'])
		writeFileSync(join(folder, name), `${name} of ${params.lot.name}\n`)
	return folder
}

describe('placeRefusalOf: no lot to judge', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('an unknown lot word, no word, a folder that is no lot, an unknown verb -> no refusal: the verb answers as today', () => {
		const lot = landingLotOf()
		const cwd = placeOf({ lot, place: 'main' })
		const folder = temporaryFolder('dialecte-no-lot-folder-')
		const handover = handoverFolderOf({ lot })

		expect([
			placeRefusalOf({ cwd, argv: ['station', 'no-such-lot', 'start', 'test-writer'] }),
			placeRefusalOf({ cwd, argv: ['station'] }),
			placeRefusalOf({ cwd, argv: ['station', folder, 'start', 'test-writer'] }),
			placeRefusalOf({ cwd, argv: ['station', handover, 'start', 'test-writer'] }),
			placeRefusalOf({ cwd, argv: ['frobnicate', lot.name] }),
		]).toEqual([undefined, undefined, undefined, undefined, undefined])
	})

	it('an index two lots hold, from the main checkout -> no refusal: the verb lists them', () => {
		const lot = landingLotOf()
		addLandingLot({ lot, name: '0001-repo-twin', branch: 'feat/twin' })
		const cwd = placeOf({ lot, place: 'main' })

		expect(
			placeRefusalOf({ cwd, argv: ['station', '0001', 'start', 'test-writer'] }),
		).toBeUndefined()
	})
})
