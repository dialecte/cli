/**
 * What a package declares counts as it stands at the lot base: a lot's edit of it changes nothing for that lot, in the
 * hash of its receipts, its base run and its round red. Each case runs real vitest runs on its own scratch package.
 */
import { copyFileSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import {
	ADD_THROWING,
	BASE_UNREAD_NOTE,
	FOLDER_OFFSET_FILE,
	OFFSET_CHANGED,
	OFFSET_FILE,
	OFFSET_RIGHT,
} from '../../test/package-declaration-lot.constants.ts'
import { commitAll, unreadTextOf, unresolveBase } from '../../test/package-declaration-lot.ts'
import { git, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { VITEST_FOLDER } from '../../test/scratch-vitest-package.constants.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import {
	createLotVitestPackage,
	handToImplementer,
	startTestWriter,
} from '../../test/tdd-store-lot-package.ts'
import {
	TDO_ADD_IMPLEMENTED,
	TDO_ADD_STUB,
	TDO_ADD_TEST,
	TDO_CASE,
	TDO_GUARD_SCENARIO_TIMEOUT,
} from '../../test/tdo-guard-production.constants.ts'
import { receiptsAfter, tdd } from '../../test/tdo-guard-production.ts'
import { roundNames } from '../lib/review-rounds/round-names.ts'
import { findRoundRed } from '../lib/tdd/round-red.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { WRITTEN_AFTER_CODE } from '../lib/tdd/tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

const ADD_FILE = 'src/add.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A branch `lot` of a vitest package whose `main` holds `files` and declares `dialecte`. */
function lotPackage(params: {
	files: Record<string, string>
	dialecte?: Record<string, unknown>
}): string {
	const root = createVitestPackage({
		files: params.files,
		...(params.dialecte && { dialecte: params.dialecte }),
	})
	git({ root, args: ['checkout', '-q', '-b', 'lot'] })
	return root
}

/** The lot's `package.json`, declaring `dialecte`. */
function declare(params: { root: string; dialecte: Record<string, unknown> }): void {
	const manifest = {
		name: 'demo',
		type: 'module',
		devDependencies: { vitest: '^4.1.8' },
		dialecte: params.dialecte,
	}
	writeFiles({
		root: params.root,
		files: { 'package.json': `${JSON.stringify(manifest, null, '\t')}\n` },
	})
}

function lastProductionHash(root: string): string | undefined {
	return receiptsAfter({ root, before: 0 }).at(-1)?.productionHash
}

type Row = {
	row: string
	/** The file the lot's declaration takes out of production, or would. */
	offset: string
	baseDialecte?: Record<string, unknown>
	lotDialecte: Record<string, unknown>
	/** How the edit of the declaration is left: committed or not. */
	settle: (root: string) => void
	argv: string[]
}

/** The edit stays in the work tree. */
function leaveUncommitted(): void {}

describe('tdd over a declaration the lot edited', { timeout: TDO_GUARD_SCENARIO_TIMEOUT }, () => {
	const declaresGenerated = { generatedDocs: [OFFSET_FILE] }

	it.each<Row>([
		{
			row: 'generatedDocs, committed → the file stays production',
			offset: OFFSET_FILE,
			lotDialecte: declaresGenerated,
			settle: commitAll,
			argv: ['red'],
		},
		{
			row: 'generatedDocs, not committed → the file stays production',
			offset: OFFSET_FILE,
			lotDialecte: declaresGenerated,
			settle: leaveUncommitted,
			argv: ['red'],
		},
		{
			row: 'a production folder dropped, committed → the file stays production',
			offset: FOLDER_OFFSET_FILE,
			baseDialecte: { tdd: { production: ['src/test'] } },
			lotDialecte: {},
			settle: commitAll,
			argv: ['red'],
		},
		{
			row: '--base HEAD after the committed edit → the lot base still counts',
			offset: OFFSET_FILE,
			lotDialecte: declaresGenerated,
			settle: commitAll,
			argv: ['red', '--base', 'HEAD'],
		},
		{
			row: 'a lot base that cannot be resolved, --base main → the declaration at main counts',
			offset: OFFSET_FILE,
			lotDialecte: { ...declaresGenerated, baseBranch: 'nowhere' },
			settle: commitAll,
			argv: ['red', '--base', 'main'],
		},
	])('$row', async function (row) {
		const root = lotPackage({
			files: { [ADD_FILE]: TDO_ADD_STUB, [row.offset]: OFFSET_RIGHT },
			...(row.baseDialecte && { dialecte: row.baseDialecte }),
		})
		declare({ root, dialecte: row.lotDialecte })
		row.settle(root)
		writeFiles({ root, files: { [TDO_CASE.file]: TDO_ADD_TEST } })

		const first = await tdd({ cwd: root, argv: row.argv })
		const firstHash = lastProductionHash(root)
		writeFileSync(join(root, row.offset), OFFSET_CHANGED)
		const second = await tdd({ cwd: root, argv: row.argv })

		expect({
			exitCodes: [first.exitCode, second.exitCode],
			hashMoved: lastProductionHash(root) !== firstHash,
		}).toEqual({ exitCodes: [0, 0], hashMoved: true })
	})

	it('a lot declares its source generated, the case runs green → the base run judges it by the base declaration: written after the code', async () => {
		const root = lotPackage({ files: { [ADD_FILE]: ADD_THROWING } })
		declare({ root, dialecte: { generatedDocs: [ADD_FILE] } })
		writeFiles({ root, files: { [ADD_FILE]: TDO_ADD_IMPLEMENTED } })
		commitAll(root)
		writeFiles({ root, files: { [TDO_CASE.file]: TDO_ADD_TEST } })

		await tdd({ cwd: root, argv: ['red'] })

		expect(receiptsAfter({ root, before: 0 }).at(-1)?.reason).toBe(WRITTEN_AFTER_CODE)
	})

	it('a base package.json that does not parse, repaired in the lot → the red goes through and says whose declaration counts', async () => {
		const root = createVitestPackage({ files: { [ADD_FILE]: TDO_ADD_STUB } })
		writeFileSync(join(root, 'package.json'), '{')
		commitAll(root)
		git({ root, args: ['checkout', '-q', '-b', 'lot'] })
		declare({ root, dialecte: {} })
		commitAll(root)
		writeFiles({ root, files: { [TDO_CASE.file]: TDO_ADD_TEST } })

		const red = await tdd({ cwd: root, argv: ['red'] })

		const noted = red.output.split('\n').some((line) => BASE_UNREAD_NOTE.test(line))
		expect({ exitCode: red.exitCode, noted }).toEqual({ exitCode: 0, noted: true })
	})

	it('a worktree package.json that does not parse → refused with the text naming the file, nothing recorded', async () => {
		const root = lotPackage({ files: { [ADD_FILE]: TDO_ADD_STUB } })
		writeFiles({ root, files: { 'package.json': '{', [TDO_CASE.file]: TDO_ADD_TEST } })

		const red = await tdd({ cwd: root, argv: ['red'] }).catch(function thrown(error: Error) {
			return { exitCode: undefined, output: `threw: ${error.message}` }
		})

		expect({
			exitCode: red.exitCode,
			named: red.output.includes('package.json'),
			receipts: receiptsAfter({ root, before: 0 }).length,
		}).toEqual({ exitCode: 1, named: true, receipts: 0 })
	})

	it('a round throwaway, a file its base declaration keeps production changed beyond the snapshot → no round red', async () => {
		const root = lotPackage({ files: { [ADD_FILE]: TDO_ADD_STUB, [OFFSET_FILE]: OFFSET_RIGHT } })
		declare({ root, dialecte: { generatedDocs: [OFFSET_FILE] } })
		commitAll(root)
		const throwaway = join(temporaryFolder('dialecte-round-'), 'tree')
		git({ root, args: ['worktree', 'add', '-q', '-b', 'lot-round-1', throwaway] })
		mkdirSync(join(throwaway, 'node_modules', '.bin'), { recursive: true })
		symlinkSync(VITEST_FOLDER, join(throwaway, 'node_modules', 'vitest'))
		symlinkSync(
			join('..', 'vitest', 'vitest.mjs'),
			join(throwaway, 'node_modules', '.bin', 'vitest'),
		)
		writeFiles({ root: throwaway, files: { [TDO_CASE.file]: TDO_ADD_TEST } })
		await tdd({ cwd: throwaway, argv: ['red'] })
		const lotFolder = temporaryFolder('dialecte-round-lot-')
		const names = roundNames(1)
		const snapshot = join(lotFolder, names.folder, TDO_CASE.file)
		mkdirSync(dirname(snapshot), { recursive: true })
		copyFileSync(join(throwaway, TDO_CASE.file), snapshot)
		writeFileSync(join(lotFolder, names.base), git({ root, args: ['rev-parse', 'HEAD'] }))
		// a worktree keeps its ledger in its own git folder, which the engine's reader finds
		const ledger = readLedger(throwaway)
		const caseHash =
			'failure' in ledger
				? ''
				: (ledger.entries.flatMap((entry) =>
						entry.kind === 'red' ? [entry.caseHash ?? ''] : [],
					)[0] ?? '')
		function roundRed() {
			return findRoundRed({
				lotFolder,
				worktree: root,
				packagePath: '',
				testCase: { ...TDO_CASE, project: '' },
				caseHash,
			})
		}
		const held = roundRed()?.round

		writeFileSync(join(throwaway, OFFSET_FILE), OFFSET_CHANGED)

		expect({ held, changed: roundRed()?.round }).toEqual({ held: 1, changed: undefined })
	})
})

describe(
	'tdd --base with a station open and the lot base not resolvable',
	{ timeout: TDO_GUARD_SCENARIO_TIMEOUT },
	() => {
		it('guard: an implementer station open, a file changed since its start → tdd red --base main is not refused, nothing said unread', async () => {
			const made = createLotVitestPackage()
			const { root } = made
			await startTestWriter(made)
			writeFiles({ root, files: { [ADD_FILE]: TDO_ADD_STUB, [TDO_CASE.file]: TDO_ADD_TEST } })
			await handToImplementer({ root })
			writeFiles({ root, files: { 'src/other.ts': OFFSET_CHANGED } })
			unresolveBase(root)
			const text = unreadTextOf(root)

			const red = await tdd({ cwd: root, argv: ['red', '--base', 'main'] })

			expect(red.output).not.toContain(text)
			expect(red.exitCode).toBe(0)
		})
	},
)

describe(
	'tdd over a lot base that cannot be resolved',
	{ timeout: TDO_GUARD_SCENARIO_TIMEOUT },
	() => {
		it('tdd red → the verb, then the whole refusal', async () => {
			const root = createVitestPackage({})
			unresolveBase(root)

			const red = await tdd({ cwd: root, argv: ['red'] })

			expect({ exitCode: red.exitCode, output: red.output }).toEqual({
				exitCode: 1,
				output:
					'tdd red: dialecte.baseBranch names nowhere, but there is no such branch, local or on origin; dialecte tdd red --base <ref> names the commit the declaration is read at',
			})
		})
	},
)
