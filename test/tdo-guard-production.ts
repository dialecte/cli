/**
 * The TDO fixtures (design TDO-1): a test file whose case reads a table declared above the describe, proven red then
 * green, then the table grown with production untouched. Whole scratch packages and lot worktrees, no spy.
 */
import {
	appendFileSync,
	existsSync,
	mkdirSync,
	readFileSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import { runTdd } from '../src/commands/tdd.ts'
import { appendLotEvents } from './lot-report-workspace.ts'
import { createStationLot } from './lot-station-workspace.ts'
import { writeProofKindLot } from './proof-kind-fixture.ts'
import { git, writeFiles } from './scratch-repository.ts'
import { VITEST_FOLDER } from './scratch-vitest-package.constants.ts'
import { stationMove, timeAtSecond } from './station-records-workspace.ts'
import {
	TDO_ADD_IMPLEMENTED,
	TDO_ADD_STUB,
	TDO_ADD_TEST,
	TDO_CASE,
	TDO_NOW,
	TDO_REVISED_REASON,
} from './tdo-guard-production.constants.ts'

import type { TddLedger, TddReceipt } from '../src/lib/tdd/tdd.types.ts'
import type { StationLot } from './lot-station-workspace.types.ts'

/** A working store lot whose worktree is a vitest package (as the rollback scenarios build it). */
export function lotVitestPackage(): { root: string; lot: StationLot } {
	const lot = createStationLot({ repositoryIsWorktree: true })
	const root = lot.cwd
	writeFiles({
		root,
		files: {
			'package.json': `${JSON.stringify({ name: 'demo', type: 'module', devDependencies: { vitest: '^4.1.8' } }, null, '\t')}\n`,
			'.gitignore': 'node_modules\n.dialecte/\n',
		},
	})
	git({ root, args: ['add', '-A'] })
	git({ root, args: ['commit', '-q', '--no-verify', '-m', 'chore: a vitest package'] })
	mkdirSync(join(root, 'node_modules', '.bin'), { recursive: true })
	symlinkSync(VITEST_FOLDER, join(root, 'node_modules', 'vitest'))
	symlinkSync(join('..', 'vitest', 'vitest.mjs'), join(root, 'node_modules', '.bin', 'vitest'))
	mkdirSync(join(root, '.dialecte'), { recursive: true })
	symlinkSync(lot.lotFolder, join(root, '.dialecte', 'lot'))
	return { root, lot }
}

/** `tdd` in the package, its receipts dated TDO_NOW. */
export function tdd(params: { cwd: string; argv: string[] }) {
	return runTdd({ cwd: params.cwd, argv: params.argv, now: () => TDO_NOW })
}

export function readLedger(root: string): TddLedger {
	const path = join(root, '.git', 'dialecte-tdd.json')
	return existsSync(path)
		? (JSON.parse(readFileSync(path, 'utf8')) as TddLedger)
		: { version: 3, entries: [] }
}

/** The kinds of the ledger entries written after `before` entries. */
export function recordedSince(params: { root: string; before: number }): string[] {
	return readLedger(params.root)
		.entries.slice(params.before)
		.map((entry) => entry.kind)
}

/** The receipts written after `before` entries (freezes left out). */
export function receiptsAfter(params: { root: string; before: number }): TddReceipt[] {
	return readLedger(params.root)
		.entries.slice(params.before)
		.filter((entry): entry is TddReceipt => entry.kind !== 'freeze')
}

/** The receipts as `<kind> <name>`. */
export function receiptsSince(params: { root: string; before: number }): string[] {
	return receiptsAfter(params).map((receipt) => `${receipt.kind} ${receipt.name}`)
}

/** The TDO case proven: red on the stub, green on the implementation. */
export async function proveTdo(root: string): Promise<void> {
	writeFiles({ root, files: { 'src/add.ts': TDO_ADD_STUB, [TDO_CASE.file]: TDO_ADD_TEST } })
	await tdd({ cwd: root, argv: ['red'] })
	writeFileSync(join(root, 'src/add.ts'), TDO_ADD_IMPLEMENTED)
	await tdd({ cwd: root, argv: ['green'] })
}

/** A case-form `lot revised` entry of the TDO case: the store line, its test-writer station run and the lot file. */
export function declareTdoRevised(params: { root: string; lot: StationLot }): void {
	const { root, lot } = params
	const entry = `${TDO_CASE.file}::${TDO_CASE.name}`
	appendLotEvents({
		lot,
		events: stationMove({ lot, station: 'test-writer', step: 2, start: 100, end: null }),
	})
	appendFileSync(
		join(lot.lotFolder, 'revisions.jsonl'),
		`${JSON.stringify({ entry, reason: TDO_REVISED_REASON, at: timeAtSecond(101), station: { start: timeAtSecond(100) } })}\n`,
	)
	writeProofKindLot({ root, revised: [{ case: entry, reason: TDO_REVISED_REASON }] })
}
