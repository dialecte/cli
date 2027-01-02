/**
 * A store lot on `feat/x` of a vitest package whose base branch is `main`, and what the rows on production changed
 * outside any edit station do to it: stations run through the verb, raw station records, a moved lot base. The
 * workspace stubs the environment: the caller restores it (`vi.unstubAllEnvs`).
 */
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { runLotReview } from '../src/commands/lot-review.ts'
import { runTdd } from '../src/commands/tdd.ts'
import { readEvents } from '../src/lib/events/read-events.ts'
import { computeStateTree, hashStateTree } from '../src/lib/gate-records/state-hash.ts'
import { LANDING_FILE } from '../src/lib/handover/land-lot.constants.ts'
import { ledgerPath } from '../src/lib/tdd/tdd-files.ts'
import { recordingHost } from './land-lot.ts'
import { lotCommand } from './lot-command.ts'
import { RUN_TOKEN } from './lot-station-workspace.constants.ts'
import { isWalkRecord, recordWalkUpTo, withRunTokenIn } from './lot-station-workspace.ts'
import { eventOf } from './report-events.ts'
import { git, writeFiles } from './scratch-repository.ts'
import { ADD, DRIFT_BRANCH, FAILING_TEST, TEST_FILE } from './tdd-drift-lot.constants.ts'
import { createLotVitestPackage } from './tdd-store-lot-package.ts'

import type { StationLot } from './lot-station-workspace.types.ts'

/** The lot's worktree, on its own branch, its base commit holding `src/add.ts` and `files`. */
export function createDriftLot(
	params: { files?: Record<string, string>; dialecte?: Record<string, unknown> } = {},
): { root: string; lot: StationLot } {
	const made = createLotVitestPackage({
		files: { 'src/add.ts': ADD, ...params.files },
		dialecte: params.dialecte,
	})
	git({ root: made.root, args: ['switch', '-q', '-c', DRIFT_BRANCH] })
	return made
}

/** `lot station <lot> <words>` in the worktree, through the verb. */
function stationVerb(params: { root: string; lot: StationLot; words: string[] }) {
	const { root, lot } = params
	const words = withRunTokenIn({ lotFolder: lot.lotFolder, words: params.words })
	return lotCommand({ cwd: root, argv: ['station', lot.name, ...words], now: new Date() })
}

/** The same, which must succeed. */
async function mustRunStation(params: { root: string; lot: StationLot; words: string[] }) {
	const result = await stationVerb(params)
	if (result.exitCode !== 0)
		throw new Error(`lot station ${params.words.join(' ')} failed: ${result.output}`)
}

/** `station` started through the verb; when the walk asks records before it, they are recorded raw first. */
export async function startStation(params: {
	root: string
	lot: StationLot
	station: string
}): Promise<void> {
	const { lot, station } = params
	const words = ['start', station, '--step', '1']
	const direct = await stationVerb({ ...params, words })
	if (direct.exitCode === 0) return
	const walked = station === 'implementer-strong' ? 'implementer' : station
	recordWalkUpTo({ lot: { ...lot, worktree: params.root }, station: walked, step: 1 })
	await mustRunStation({ ...params, words })
}

/** The running `station` ended through the verb; a review ends `approve`. */
export async function endStation(params: {
	root: string
	lot: StationLot
	station: string
}): Promise<void> {
	const { station } = params
	const verdict = station.endsWith('reviewer') ? ['--verdict', 'approve'] : []
	await mustRunStation({ ...params, words: ['end', station, '--run', RUN_TOKEN, ...verdict] })
}

/** A whole run of `station`, `change` made inside it. */
export async function runStation(params: {
	root: string
	lot: StationLot
	station: string
	change?: () => void
}): Promise<void> {
	await startStation(params)
	params.change?.()
	await endStation(params)
}

/** The lot once its test-writer wrote the failing test and `files`, and ended. */
export async function writerEndedLot(
	params: { files?: Record<string, string>; dialecte?: Record<string, unknown> } = {},
): Promise<{ root: string; lot: StationLot }> {
	const made = createDriftLot(params)
	await runStation({
		...made,
		station: 'test-writer',
		change: () => writeFiles({ root: made.root, files: { [TEST_FILE]: FAILING_TEST } }),
	})
	return made
}

/** `writerEndedLot` whose red is taken: the walk gives the later stations. */
export async function redTakenLot(
	params: { files?: Record<string, string>; dialecte?: Record<string, unknown> } = {},
): Promise<{ root: string; lot: StationLot }> {
	const made = await writerEndedLot(params)
	const taken = await redIn({ root: made.root })
	if (taken.exitCode !== 0) throw new Error(`the first tdd red failed: ${taken.output}`)
	return made
}

/** `redTakenLot` whose implementer made `change` and ended. */
export async function implementerEndedLot(params: {
	change: (root: string) => void
	files?: Record<string, string>
}): Promise<{ root: string; lot: StationLot }> {
	const made = await redTakenLot({ files: params.files })
	await runStation({ ...made, station: 'implementer', change: () => params.change(made.root) })
	return made
}

/** The last station end of the lot that is no walk record, optionally of one station. */
export function lastEndOf(lot: StationLot) {
	const end = readEvents({ file: lot.eventsFile })
		.events.filter((event) => event.kind === 'station.end' && !isWalkRecord(event))
		.at(-1)
	return {
		station: String(end?.station),
		run: String(end?.run),
		at: String(end?.at),
		tree: String(end?.stateTree),
		lotBase: end?.lotBase,
	}
}

/** A raw `station.start` or `station.end` of an edit station, holding the tree of `root` now unless `fields` says. */
export function recordRaw(params: {
	root: string
	lot: Pick<StationLot, 'name' | 'eventsFile'>
	kind: 'station.start' | 'station.end'
	run: string
	station?: string
	fields?: Record<string, unknown>
}): void {
	const { root, lot, kind, run, station = 'test-writer', fields } = params
	const stateTree = computeStateTree(root)
	const event = eventOf({
		id: `raw-${run}-${kind}`,
		at: new Date().toISOString(),
		kind,
		lot: lot.name,
		run,
		station,
		step: 1,
		stateHash: hashStateTree(stateTree),
		stateTree,
		...fields,
	})
	appendFileSync(lot.eventsFile, `${JSON.stringify(event)}\n`)
}

/** The commit `main` names. */
export function mainOf(root: string): string {
	return git({ root, args: ['rev-parse', 'main'] }).trim()
}

/** `files` committed on `main`, and the lot rebased onto it: its lot base moves. */
export function rebaseOnMovedBase(params: { root: string; files?: Record<string, string> }): void {
	const { root, files = { 'README.md': 'main moved\n' } } = params
	git({ root, args: ['switch', '-q', 'main'] })
	writeFiles({ root, files })
	git({ root, args: ['add', '-f', '--', ...Object.keys(files)] })
	git({ root, args: ['commit', '-q', '--no-verify', '-m', 'chore: main moves'] })
	git({ root, args: ['switch', '-q', DRIFT_BRANCH] })
	git({ root, args: ['rebase', '-q', '--autostash', 'main'] })
}

/** `tdd red <words>` in the lot's worktree. */
export function redIn(params: { root: string; words?: string[] }) {
	const { root, words = [] } = params
	return runTdd({ cwd: root, argv: ['red', ...words], now: () => new Date() })
}

/** What a `tdd red` said of production changed since the last edit station: its refusal or its `!` lines. */
export function driftAnswerOf(answer: { exitCode: number; output: string }) {
	const lines = answer.output.split('\n')
	return {
		exitCode: answer.exitCode,
		files: lines.filter((line) => line.startsWith('  production: ')),
		marked: lines.filter((line) => line.startsWith('!')),
	}
}

/** `content` written to `file` of the worktree. */
export function put(params: { root: string; file: string; content: string }): void {
	const { root, file, content } = params
	writeFiles({ root, files: { [file]: content } })
}

/** Every change of the worktree committed on the lot's branch. */
export function commitAll(root: string): void {
	git({ root, args: ['add', '-A'] })
	git({ root, args: ['commit', '-q', '--no-verify', '-m', 'feat: the lot'] })
}

/** The first twelve characters of the commit `main` names: the lot base as the mark writes it. */
export function shortMainOf(root: string): string {
	return mainOf(root).slice(0, 12)
}

/** Sets `dialecte.baseBranch` to a branch that does not exist; the function returned writes the file back. */
export function loseBaseBranch(root: string): () => void {
	const file = join(root, 'package.json')
	const original = readFileSync(file, 'utf8')
	const manifest = JSON.parse(original) as Record<string, unknown>
	put({
		root,
		file: 'package.json',
		content: JSON.stringify({ ...manifest, dialecte: { baseBranch: 'nowhere' } }),
	})
	return () => put({ root, file: 'package.json', content: original })
}

/** The receipts of the ledger of `root` as written, the freezes left out. */
export function receiptsOf(root: string): Array<Record<string, unknown>> {
	const { entries } = JSON.parse(readFileSync(ledgerPath(root), 'utf8')) as {
		entries: Array<Record<string, unknown>>
	}
	return entries.filter((entry) => entry.kind !== 'freeze')
}

/** Every receipt of `kind` in the ledger of `root` given `fields`, everything else of the file kept. */
export function rewriteReceipts(params: {
	root: string
	kind: string
	fields: Record<string, unknown>
}): void {
	const file = ledgerPath(params.root)
	const ledger = JSON.parse(readFileSync(file, 'utf8')) as {
		entries: Array<Record<string, unknown>>
	}
	const entries = ledger.entries.map((entry) =>
		entry.kind === params.kind ? { ...entry, ...params.fields } : entry,
	)
	writeFileSync(file, JSON.stringify({ ...ledger, entries }))
}

/** The lines of `lot review <lot>` run in `root`, with no change request on the host. */
export function reviewLinesOf(params: { root: string; lot: Pick<StationLot, 'name'> }): string[] {
	const { host } = recordingHost({})
	return runLotReview({ cwd: params.root, argv: [params.lot.name], host }).output.split('\n')
}

/** `lot review` of the lot once it holds a draft pull request at its HEAD. */
export function landedReviewOf(made: { root: string; lot: StationLot }): string[] {
	const head = git({ root: made.root, args: ['rev-parse', 'HEAD'] }).trim()
	const url = 'https://host.test/pull/7'
	writeFileSync(
		join(made.lot.lotFolder, LANDING_FILE),
		JSON.stringify({
			schema: 1,
			number: 7,
			url,
			branch: 'feat/x',
			head,
			replaced: [],
			at: new Date().toISOString(),
		}),
	)
	const { host } = recordingHost({
		existing: {
			number: 7,
			url,
			title: 'feat(x): x',
			body: '',
			state: 'open',
			draft: true,
			queued: false,
			head,
			filesUrl: `${url}/files`,
		},
	})
	return runLotReview({ cwd: made.root, argv: [made.lot.name], host }).output.split('\n')
}
