/** Runs of the same verb on the same tree, and what each one answered. */
import { runTdd } from '../src/commands/tdd.ts'
import { readAcceptLines } from '../src/lib/tdd/accept-evidence.ts'
import { readLedger } from '../src/lib/tdd/tdd-files.ts'
import { RETIRED_NOW } from './revised-retired-accept.constants.ts'

import type { TddEntry } from '../src/lib/tdd/tdd.types.ts'
import type { CaseRun } from './identical-runs.types.ts'

/** The ledger's receipts of the worktree. */
export function entriesOf(root: string): TddEntry[] {
	const ledger = readLedger(root)
	if ('failure' in ledger) throw new Error(ledger.failure)
	return ledger.entries
}

/** What two runs of `tdd red` answer of the case the title names, and what they wrote. */
export async function redTwice(params: { root: string; lotFolder: string; title: string }) {
	const { root, lotFolder, title } = params
	function count(kind: string): number {
		return entriesOf(root).filter((entry) => entry.kind === kind).length
	}
	/** Refusals the lot base answered. */
	function onBase(): number {
		return entriesOf(root).filter((entry) => entry.kind === 'refused' && entry.onLotBase === true)
			.length
	}
	const accepted = count('accepted')
	const runs: { exitCode: number; line: string | undefined }[] = []
	const onLotBase: number[] = []
	for (const run of [1, 2]) {
		const before = onBase()
		const result = await runTdd({ cwd: root, argv: ['red'], now: () => RETIRED_NOW })
		const line = result.output.split('\n').find((each) => each.includes(title))
		runs.push({ exitCode: result.exitCode, line })
		onLotBase[run - 1] = onBase() - before
	}
	return {
		exitCodes: runs.map((run) => run.exitCode),
		words: runs.map((run) => run.line?.trim().split(' ')[0]),
		same: runs[0]?.line === runs[1]?.line,
		baseVerdicts: onLotBase,
		accepted: count('accepted') - accepted,
		confirmed: readAcceptLines({ lotFolder, package: '' }).filter(
			(line) => line.kind === 'confirmed',
		).length,
	}
}

/** The exit and the case's line of each of two runs of the verb on the same tree. */
export async function verbTwice(params: {
	root: string
	verb: 'red' | 'green'
	title: string
}): Promise<[CaseRun, CaseRun]> {
	const { root, verb, title } = params
	async function once(): Promise<CaseRun> {
		const result = await runTdd({ cwd: root, argv: [verb], now: () => RETIRED_NOW })
		const line = result.output.split('\n').find((each) => each.includes(title))
		return { exitCode: result.exitCode, line: line?.trim() ?? 'no line names the case' }
	}
	return [await once(), await once()]
}

/** The side a line states: its first word. */
export function wordOf(run: CaseRun): string {
	return run.line.split(' ')[0] ?? ''
}
