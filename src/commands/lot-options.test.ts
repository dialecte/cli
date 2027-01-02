/**
 * A `lot` line holding an option its verb does not take, or a value option followed by an option word, is refused
 * before the verb runs: nothing written or pushed. Every case runs in a throwaway lot with a bare origin.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { commitOwn, lotStateNameOf, startedLotOf } from '../../test/landing-lot.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { snapshotOf } from '../../test/lot-start-workspace.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { COMMAND_MAP } from '../lib/command-map/command-map.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { LandingLot } from '../../test/landing-lot.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** The word a row writes where the lot's name goes. */
const LOT = '<lot>'
const DECLARATION = '.dialecte/lot.json'
const NOTE =
	"every verb - an option the verb's usage lines do not name is refused before the verb runs (exit 2, nothing written or pushed), a value option followed by another option needs a value, and a one-dash option is never taken as text; a text that starts with an option's name follows -- where the verb takes a text, and stands after a word in a reason of accept, revised, gone, voided, moved and exempt"

type Place = 'worktree' | 'main'
type Line = { place: Place; argv: string[] }

/** A started lot with one commit of its own; with `inPackage`, its worktree holds a `package.json`. */
function lotOf(params: { inPackage?: boolean; declaration?: object } = {}): LandingLot {
	const lot = startedLotOf()
	commitOwn({ lot, file: 'src/dataflow/own.ts' })
	if (params.inPackage)
		writeFiles({ root: lot.worktree, files: { 'package.json': '{ "name": "scratch" }\n' } })
	if (params.declaration)
		writeFiles({
			root: lot.worktree,
			files: { [DECLARATION]: `${JSON.stringify(params.declaration)}\n` },
		})
	return lot
}

function declarationOf(lot: LandingLot): unknown {
	const path = join(lot.worktree, DECLARATION)
	return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as unknown) : undefined
}

/** What a refused line leaves as it was: the lot folder, the declaration, the worktree and origin's refs. */
function stateOf(lot: LandingLot) {
	return {
		lotFolder: snapshotOf(lot.lotFolder),
		declaration: declarationOf(lot),
		worktree: git({ root: lot.worktree, args: ['status', '--porcelain'] }),
		head: git({ root: lot.worktree, args: ['rev-parse', 'HEAD'] }),
		origin: git({ root: lot.workspace.repository, args: ['ls-remote', lot.repository.origin] }),
	}
}

/** The line run on the lot, from its worktree or its main checkout: the result, and the state on both sides. */
async function ranOn(params: { lot: LandingLot; line: Line }) {
	const { lot, line } = params
	const before = stateOf(lot)
	const result = await lotCommand({
		cwd: line.place === 'main' ? lot.workspace.repository : lot.worktree,
		argv: line.argv.map((word) => (word === LOT ? lot.name : word)),
	})
	return { result, before, after: stateOf(lot) }
}

function refusalOf(params: { verb: string; fault: string }) {
	return { exitCode: 2, output: `lot ${params.verb}: ${params.fault}: nothing run` }
}

function unknown(option: string): string {
	return `unknown option ${option}`
}

function needsValue(option: string): string {
	return `${option} needs a value`
}

function inMain(...argv: string[]): Line {
	return { place: 'main', argv }
}

function inWorktree(...argv: string[]): Line {
	return { place: 'worktree', argv }
}

type Refused = [string, Line, string]

describe(
	'lot: an option the verb does not take is refused',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('1 land <lot> --dry-run → exit 2 with the one line, unchanged, origin has no lot branch', async () => {
			const lot = lotOf()

			const ran = await ranOn({ lot, line: inWorktree('land', LOT, '--dry-run') })

			expect({
				result: ran.result,
				after: ran.after,
				branchOnOrigin: ran.after.origin.includes(`refs/heads/${lot.branch}`),
			}).toEqual({
				result: refusalOf({ verb: 'land', fault: unknown('--dry-run') }),
				after: ran.before,
				branchOnOrigin: false,
			})
		})

		it.each<Refused>([
			[
				'2 land <lot> --dry-run=true',
				inWorktree('land', LOT, '--dry-run=true'),
				unknown('--dry-run=true'),
			],
			['2 land <lot> -- --dry-run', inWorktree('land', LOT, '--', '--dry-run'), unknown('--')],
			['2 land <lot> --full', inWorktree('land', LOT, '--full'), unknown('--full')],
			['4 close <lot> --dry-run', inMain('close', LOT, '--dry-run'), unknown('--dry-run')],
			['4 close <lot> -n', inMain('close', LOT, '-n'), unknown('-n')],
			['4 close <lot> -n1', inMain('close', LOT, '-n1'), unknown('-n1')],
			['4 close <lot> -n=1', inMain('close', LOT, '-n=1'), unknown('-n=1')],
			[
				'4 close --feature f --dry-run',
				inMain('close', '--feature', 'f', '--dry-run'),
				unknown('--dry-run'),
			],
			[
				'5 prune <lot> --yes --dry-run',
				inMain('prune', LOT, '--yes', '--dry-run'),
				unknown('--dry-run'),
			],
			['5 prune --feature --yes', inMain('prune', '--feature', '--yes'), needsValue('--feature')],
			['10b land --remove <lot>', inWorktree('land', '--remove', LOT), unknown('--remove')],
		])('%s → exit 2 with the one line, unchanged', async (_row, line, fault) => {
			const lot = lotOf()

			const ran = await ranOn({ lot, line })

			expect({ result: ran.result, after: ran.after }).toEqual({
				result: refusalOf({ verb: line.argv[0], fault }),
				after: ran.before,
			})
		})

		it('3 land <lot> --dry-run --json → exit 2, { schema, error, next: null }, unchanged', async () => {
			const lot = lotOf()

			const ran = await ranOn({ lot, line: inWorktree('land', LOT, '--dry-run', '--json') })

			expect({
				exitCode: ran.result.exitCode,
				output: ran.result.output,
				after: ran.after,
			}).toEqual({
				exitCode: 2,
				output: JSON.stringify(
					{ schema: 1, error: 'lot land: unknown option --dry-run: nothing run', next: null },
					null,
					2,
				),
				after: ran.before,
			})
		})

		it.each<Refused>([
			['6 exempt --dry-run', inWorktree('exempt', '--dry-run'), unknown('--dry-run')],
			['6 gone a.ts --dry-run', inWorktree('gone', 'a.ts', '--dry-run'), unknown('--dry-run')],
			[
				'6 moved a.ts b.ts --dry-run',
				inWorktree('moved', 'a.ts', 'b.ts', '--dry-run'),
				unknown('--dry-run'),
			],
			[
				'7 accept <case> --dry-run',
				inWorktree('accept', 'a.test.ts::x', '--dry-run'),
				unknown('--dry-run'),
			],
			[
				'7 accept <case> --dry-run --by --lot',
				inMain('accept', 'a.test.ts::x', '--dry-run', '--by', 'person-a', '--lot', LOT),
				unknown('--dry-run'),
			],
			[
				'7 revised a.test.ts --dry-run',
				inWorktree('revised', 'a.test.ts', '--dry-run'),
				unknown('--dry-run'),
			],
			[
				'7 gone <case> --dry-run --by --lot',
				inMain('gone', 'a.test.ts::x', '--dry-run', '--by', 'person-a', '--lot', LOT),
				unknown('--dry-run'),
			],
			[
				'7 voided <case> --dry-run --by --lot',
				inMain('voided', 'a.test.ts::x', '--dry-run', '--by', 'person-a', '--lot', LOT),
				unknown('--dry-run'),
			],
			[
				'7 moved <case> <case> --dry-run',
				inWorktree('moved', 'a.test.ts::x', 'b.test.ts::x', '--dry-run'),
				unknown('--dry-run'),
			],
			['10b exempt --remove', inWorktree('exempt', '--remove'), unknown('--remove')],
		])(
			'%s, in a package → exit 2 with the one line, no lot.json written',
			async (_row, line, fault) => {
				const lot = lotOf({ inPackage: true })

				const ran = await ranOn({ lot, line })

				expect({ result: ran.result, after: ran.after }).toEqual({
					result: refusalOf({ verb: line.argv[0], fault }),
					after: ran.before,
				})
			},
		)

		it('12 moved a.ts --remove b.ts, in a package → exit 2 with the one line, no lot.json written', async () => {
			const lot = lotOf({ inPackage: true })

			const ran = await ranOn({ lot, line: inWorktree('moved', 'a.ts', '--remove', 'b.ts') })

			expect({ result: ran.result, after: ran.after }).toEqual({
				result: refusalOf({ verb: 'moved', fault: '--remove comes first' }),
				after: ran.before,
			})
		})

		it.each<Refused>([
			[
				'12b accept <case> --remove reason',
				inWorktree('accept', 'a.test.ts::x', '--remove', 'reason'),
				'--remove comes first',
			],
			[
				'12c revised a.test.ts --remove b.test.ts',
				inWorktree('revised', 'a.test.ts', '--remove', 'b.test.ts'),
				'--remove comes first',
			],
			[
				'12d gone a.ts --remove x',
				inWorktree('gone', 'a.ts', '--remove', 'x'),
				'--remove comes first',
			],
		])(
			'%s, in a package → exit 2 with the one line, no lot.json written',
			async (_row, line, fault) => {
				const lot = lotOf({ inPackage: true })

				const ran = await ranOn({ lot, line })

				expect({ result: ran.result, after: ran.after }).toEqual({
					result: refusalOf({ verb: line.argv[0], fault }),
					after: ran.before,
				})
			},
		)
	},
)

describe(
	'lot: an option is never taken as a value or a text',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each<Refused>([
			[
				'8 stop <lot> --reason --dry-run',
				inWorktree('stop', LOT, '--reason', '--dry-run'),
				needsValue('--reason'),
			],
			[
				'8 stop <lot> --reason -n',
				inWorktree('stop', LOT, '--reason', '-n'),
				needsValue('--reason'),
			],
			[
				'8 stop <lot> --reason --',
				inWorktree('stop', LOT, '--reason', '--'),
				needsValue('--reason'),
			],
			[
				'8 stop <lot> --reason --Dry-Run',
				inWorktree('stop', LOT, '--reason', '--Dry-Run'),
				needsValue('--reason'),
			],
			[
				'8 stop <lot> --reason --dry_run',
				inWorktree('stop', LOT, '--reason', '--dry_run'),
				needsValue('--reason'),
			],
			[
				'8 scope <lot> --add --dry-run',
				inMain('scope', LOT, '--add', '--dry-run', '--by', 'person-a', '--reason', 'r'),
				needsValue('--add'),
			],
			[
				'8a standard <lot> outside note -n',
				inWorktree('standard', LOT, 'outside', 'note', '-n'),
				unknown('-n'),
			],
			['8a answer <lot> q1 -n', inMain('answer', LOT, 'q1', '-n'), unknown('-n')],
		])('%s → exit 2 with the one line, unchanged and still working', async (_row, line, fault) => {
			const lot = lotOf()

			const ran = await ranOn({ lot, line })

			expect({ result: ran.result, after: ran.after, state: lotStateNameOf(lot) }).toEqual({
				result: refusalOf({ verb: line.argv[0], fault }),
				after: ran.before,
				state: 'working',
			})
		})

		it('8 verify <lot> --by person-a --note --json → exit 2 saying --note needs a value, unchanged', async () => {
			const lot = lotOf()

			const ran = await ranOn({
				lot,
				line: inMain('verify', LOT, '--by', 'person-a', '--note', '--json'),
			})

			expect({ result: ran.result, after: ran.after }).toEqual({
				result: {
					exitCode: 2,
					output: expect.stringContaining('lot verify: --note needs a value: nothing run'),
				},
				after: ran.before,
			})
		})

		it('8b stop <lot> --reason "--json is ignored" → stopped, that text its reason (guard)', async () => {
			const lot = lotOf()

			const ran = await ranOn({
				lot,
				line: inWorktree('stop', LOT, '--reason', '--json is ignored'),
			})

			expect({
				exitCode: ran.result.exitCode,
				records: Object.values(ran.after.lotFolder).some((text) =>
					text.includes('--json is ignored'),
				),
				working: lotStateNameOf(lot) === 'working',
			}).toEqual({ exitCode: 0, records: true, working: false })
		})

		it('8b stop <lot> --reason "--dry-run=true is ignored" → stopped, that text its reason (guard)', async () => {
			const lot = lotOf()
			const reason = '--dry-run=true is ignored'

			const ran = await ranOn({ lot, line: inWorktree('stop', LOT, '--reason', reason) })

			expect({
				exitCode: ran.result.exitCode,
				records: Object.values(ran.after.lotFolder).some((text) =>
					text.includes(JSON.stringify(reason)),
				),
				working: lotStateNameOf(lot) === 'working',
			}).toEqual({ exitCode: 0, records: true, working: false })
		})

		it('8b standard <lot> outside -- -n → written, the note -n (guard)', async () => {
			const lot = lotOf()

			const ran = await ranOn({ lot, line: inWorktree('standard', LOT, 'outside', '--', '-n') })

			expect({
				exitCode: ran.result.exitCode,
				written: ran.after.lotFolder['standard.json'],
			}).toEqual({ exitCode: 0, written: expect.stringContaining('"-n"') })
		})
	},
)

describe('lot: what answers as before', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('9 land <lot> --draft → its own refusal (guard)', async () => {
		const lot = lotOf()

		const ran = await ranOn({ lot, line: inWorktree('land', LOT, '--draft') })

		expect({ result: ran.result, after: ran.after }).toEqual({
			result: {
				exitCode: 2,
				output: 'lot land: --draft is gone: lot land always drafts now; queue with lot approve',
			},
			after: ran.before,
		})
	})

	it('9 land <lot> --json → not refused for the option (guard)', async () => {
		const lot = lotOf()

		const ran = await ranOn({ lot, line: inWorktree('land', LOT, '--json') })

		expect({
			exitCode: ran.result.exitCode,
			optionRefused: ran.result.output.includes('unknown option'),
		}).toEqual({ exitCode: 1, optionRefused: false })
	})

	it('10 gone --remove --dry-run with that entry in lot.json → dropped (guard)', async () => {
		const lot = lotOf({
			inPackage: true,
			declaration: { gone: [{ file: '--dry-run', reason: 'r' }] },
		})

		const ran = await ranOn({ lot, line: inWorktree('gone', '--remove', '--dry-run') })

		expect({
			exitCode: ran.result.exitCode,
			left: JSON.stringify(ran.after.declaration).includes('--dry-run'),
		}).toEqual({ exitCode: 0, left: false })
	})

	it('11 gone a.ts "-5 rows, gone with the table" → written (guard)', async () => {
		const lot = lotOf({ inPackage: true })

		const ran = await ranOn({
			lot,
			line: inWorktree('gone', 'a.ts', '-5 rows, gone with the table'),
		})

		expect({ exitCode: ran.result.exitCode, declaration: ran.after.declaration }).toMatchObject({
			exitCode: 0,
			declaration: { gone: [{ file: 'a.ts', reason: '-5 rows, gone with the table' }] },
		})
	})
})

describe('lot: the help note', () => {
	it('B the notes say the rule for every verb, beside the three older notes of every verb', () => {
		const everyVerb = (COMMAND_MAP.lot.notes ?? []).filter((note) =>
			note.startsWith('every verb - '),
		)

		expect(everyVerb).toEqual(
			expect.arrayContaining([
				NOTE,
				expect.stringContaining('every verb - the cli floor'),
				expect.stringContaining('every verb - a worktree never judges its own repository'),
				expect.stringContaining('every verb - a stale build judges nothing'),
			]),
		)
	})
})
