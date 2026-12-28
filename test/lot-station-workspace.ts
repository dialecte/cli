/** A scratch store with one lot, and the calls of `lot station` the station tests make against it. */
import {
	appendFileSync,
	chmodSync,
	existsSync,
	mkdirSync,
	readFileSync,
	realpathSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import { lotStation } from '../src/commands/lot-station.ts'
import { runLot } from '../src/commands/lot.ts'
import { readEvents } from '../src/lib/events/read-events.ts'
import { roundNames } from '../src/lib/review-rounds/round-names.ts'
import { readLotStateInput, registryOfLotFolder } from '../src/lib/store/lot-records.ts'
import { STATION_NAMES } from '../src/lib/store/next-station.constants.ts'
import { readStationNext } from '../src/lib/store/station-records.ts'
import { appendStoreList } from '../src/lib/store/store-list.ts'
import { STORE_FILES } from '../src/lib/store/store.constants.ts'
import { createBriefWorkspace, writeStoreLot } from './brief-workspace.ts'
import { headOf } from './handover-store-scenario.ts'
import {
	LINKED_WORKTREES_FOLDER,
	RUN_TOKEN,
	STATION_LOT,
} from './lot-station-workspace.constants.ts'
import { LOT_LINK_SEGMENTS } from './lot-stores.constants.ts'
import { linkLot } from './lot-stores.ts'
import { eventOf, timeOf } from './report-events.ts'
import { git } from './scratch-repository.ts'
import { commonGitDirOf } from './scratch-tree.ts'
import { SNAPSHOT_BASE_SHA, SNAPSHOT_STATE_HASH } from './station-records-workspace.constants.ts'
import { entryOf, transitionOf, writeRecordFile } from './store-records.ts'

import type { LotStatusStation } from '../src/factory/json-schema/generated/lot-status.schema.generated.ts'
import type { CommandResult } from '../src/lib/command-result.types.ts'
import type { LotEvent } from '../src/lib/events/event.types.ts'
import type { StationAnswer, StationLot, StationRecording } from './lot-station-workspace.types.ts'

/**
 * A workspace whose store holds the lot `name`, in the state asked for (`working` unless said); its identity names
 * the workspace's repository. The caller restores the environment (`vi.unstubAllEnvs`).
 */
export function createStationLot(
	params: {
		name?: string
		state?: 'working' | 'committed' | 'canceled' | 'failed'
		simulated?: boolean
		/** The identity's feature; the records' fixed one when left out. */
		feature?: string
		/** The identity names the worktree through a link to the folder that holds it: not the real spelling. */
		symlinkedWorktree?: boolean
		/** The identity names the workspace's repository as the lot's worktree (the tests run inside it). */
		repositoryIsWorktree?: boolean
		/**
		 * The identity records the workspace repository's HEAD as its base, a commit the repository holds; the records'
		 * fixed one when left out.
		 */
		heldBase?: boolean
	} = {},
): StationLot {
	const name = params.name ?? STATION_LOT
	const state = params.state ?? 'working'
	const workspace = createBriefWorkspace()
	// the worktree is named by its real path, as `worktree add` names it (the step events name the same)
	const realTop = realpathSync(workspace.workspace)
	const worktree = params.repositoryIsWorktree
		? realpathSync(workspace.repository)
		: params.symlinkedWorktree
			? join(linkedFolderOf({ realTop }), name)
			: join(realTop, '.worktrees', name)
	const lotFolder = writeStoreLot({
		workspace,
		name,
		scope: ['src/'],
		branch: `feat/${name.split('-').slice(2).join('-')}`,
		simulated: params.simulated,
		feature: params.feature,
		worktree,
		repository: workspace.repository,
		...(params.heldBase && { base: { ref: 'main', commit: headOf(workspace.repository) } }),
		...(state === 'committed' && { registry: 'committed' as const }),
		...((state === 'canceled' || state === 'failed') && {
			later: [transitionOf({ seq: 2, state })],
		}),
	})
	return {
		workspace,
		name,
		lotFolder,
		cwd: workspace.repository,
		eventsFile: join(lotFolder, STORE_FILES.events),
		worktree,
		inWorktree: !params.repositoryIsWorktree && params.simulated !== true,
	}
}

/** A link beside `.worktrees` that leads to it: the worktrees reached through it have another spelling. */
function linkedFolderOf(params: { realTop: string }): string {
	const target = join(params.realTop, '.worktrees')
	const link = join(params.realTop, LINKED_WORKTREES_FOLDER)
	mkdirSync(target, { recursive: true })
	symlinkSync(target, link)
	return link
}

/** The lot, working so far, is committed now: its registry entry says so (what the hand-over run writes last). */
export function commitStationLot(lot: StationLot): void {
	writeRecordFile({
		folder: lot.workspace.registry,
		name: `${lot.name}.json`,
		text: JSON.stringify(entryOf({ state: 'committed', folder: lot.lotFolder })),
	})
}

/**
 * The folder a lot's own verbs run from: its worktree, made on first use as a work tree the lot's store is read from (a
 * `.git` entry with a commondir and a HEAD, which git reads as the workspace's repository, and `.dialecte/lot`, what the
 * place guard and the lot lookup read), and left as it is when a test made it already, or changed its HEAD since; the
 * repository for a simulated lot and the repository-is-worktree shape. `createStationLot` makes none, so a lot whose
 * worktree is gone stays gone until a verb is run from here.
 */
export function workplaceOf(params: { lot: StationLot }): string {
	const { lot } = params
	if (!lot.inWorktree) return lot.cwd
	const gitFolder = join(lot.worktree, '.git')
	const head = join(gitFolder, 'HEAD')
	const commondir = join(gitFolder, 'commondir')
	mkdirSync(gitFolder, { recursive: true })
	if (!existsSync(head)) {
		// a folder with no git of its own reads the store through its commondir, as a linked worktree's git folder does
		const common = join(lot.workspace.repository, '.git')
		writeFileSync(commondir, `${common}\n`)
		writeFileSync(head, readFileSync(join(common, 'HEAD'), 'utf8'))
	} else if (!existsSync(commondir))
		// a repository a test made in the worktree finds no store of its own: the lot's id resolves through the list
		appendStoreList({ store: lot.workspace.store })
	if (!existsSync(join(lot.worktree, ...LOT_LINK_SEGMENTS)))
		linkLot({ worktree: lot.worktree, lotFolder: lot.lotFolder })
	return lot.worktree
}

/**
 * The words with each `RUN_TOKEN` filled in with the run of the lot's last `station.start` (the walk's own records left out): a table row names its end's
 * run before any run exists, and the call that ends it reads the run its own start printed. A lot with no start leaves
 * the token as the run id `no-start`, which names no start of the lot.
 */
export function withRunToken(params: { lot: StationLot; words: string[] }): string[] {
	return withRunTokenIn({ lotFolder: params.lot.lotFolder, words: params.words })
}

/** `withRunToken` for a lot known by its store folder alone (the rebuilt lots of the tdd tests). */
export function withRunTokenIn(params: { lotFolder: string; words: string[] }): string[] {
	if (!params.words.includes(RUN_TOKEN)) return params.words
	const { events } = readEvents({ file: join(params.lotFolder, STORE_FILES.events) })
	const started = events.filter((event) => event.kind === 'station.start' && !isWalkRecord(event))
	const run = String(started.at(-1)?.run ?? 'no-start')
	return params.words.map((word) => (word === RUN_TOKEN ? run : word))
}

/** `lot station <lot's full name> <words>` from the lot's workplace. */
export function station(lot: StationLot, words: string[]): CommandResult {
	return runLot({
		cwd: workplaceOf({ lot }),
		argv: ['station', lot.name, ...withRunToken({ lot, words })],
	})
}

/**
 * `lot station <lot's full name> <words>` through the verb alone, from the lot's repository: no place guard, no
 * worktree made. For the cases of what the verb records when the lot's worktree is gone, which `runLot` refuses.
 */
export function stationOfGoneWorktree(params: { lot: StationLot; words: string[] }): CommandResult {
	return lotStation({
		cwd: params.lot.cwd,
		argv: [params.lot.name, ...withRunToken({ lot: params.lot, words: params.words })],
	})
}

/**
 * A `station.start` of `station` appended to the lot's events with plain `fs`: the run it holds is returned. For a lot
 * whose state refuses the verb's own start (a committed, canceled or failed lot), or a case that needs no start verb.
 */
export function writeStart(params: {
	lot: StationLot
	station: string
	/** The start's step, round or attempt. */
	key?: Record<string, number>
}): string {
	const id = `ev-written-start-${params.station}`
	appendFileSync(
		params.lot.eventsFile,
		`${JSON.stringify(
			eventOf({
				id,
				at: new Date().toISOString(),
				kind: 'station.start',
				lot: params.lot.name,
				run: id,
				station: params.station,
				...params.key,
				pid: process.pid,
			}),
		)}\n`,
	)
	return id
}

/**
 * The file of the loose object `revision` names in the repository at `root` (`<tree>`, `<tree>:src`): what a case
 * removes, empties or locks to make git lose or fail to read it.
 */
export function looseObjectOf(params: { root: string; revision: string }): string {
	const { root, revision } = params
	const id = git({ root, args: ['rev-parse', revision] }).trim()
	return join(commonGitDirOf(root), 'objects', id.slice(0, 2), id.slice(2))
}

/** The object `revision` names, its file overwritten with what git calls a damaged object; its full id. */
export function damageObject(params: { root: string; revision: string }): string {
	const { root, revision } = params
	const id = git({ root, args: ['rev-parse', revision] }).trim()
	const file = looseObjectOf({ root, revision: id })
	chmodSync(file, 0o644)
	writeFileSync(file, 'garbage garbage')
	return id
}

/** The line a refusal gives for the damaged object `id` that nothing holds. */
export function moveLineOf(params: { root: string; id: string }): string {
	const { root, id } = params
	const file = looseObjectOf({ root, revision: id })
	const folder = `${commonGitDirOf(root)}/dialecte-damaged-objects`
	return `git calls object ${id} damaged and no branch, worktree, stash or index holds it: create ${folder}/, move ${file} to ${folder}/${id}, then run the call again`
}

/** The events the lot's file holds, read by the library. */
export function eventsOf(lot: StationLot): LotEvent[] {
	return readEvents({ file: lot.eventsFile }).events
}

/**
 * Runs the calls in order (each is given the answers so far, to name a run an earlier call made), then reads the
 * lot's events: what a case compares.
 */
export function recordedAfter(
	lot: StationLot,
	calls: ReadonlyArray<(previous: StationAnswer[]) => CommandResult>,
): StationRecording {
	const answers: StationAnswer[] = []
	for (const call of calls) answers.push(answerOf(call(answers)))
	return { answers, events: eventsOf(lot) }
}

function answerOf(result: CommandResult): StationAnswer {
	let json: any
	try {
		json = JSON.parse(result.output)
	} catch {
		json = undefined
	}
	return { exitCode: result.exitCode, output: result.output, json }
}

/**
 * Records what the walk asks before `station` (at `step` or `round`), in its own order: each station it names runs and
 * ends, each check passes, each snapshot is taken. A review ends `approve`; a reviewer ends `fix-then-repass` when a
 * later round or its round's fixer or adjudicator is asked, a fixer `disagreed` when its adjudicator is asked, an
 * independent review asks a fix when its fixer is asked. Records are raw, runs named `walk-…`, timed before the test
 * day's clock or at the lot's last event (a tie keeps file order). A name outside the walk or a simulated lot records
 * nothing; a `station` already running (a retry of its start) records nothing more. Throws when the walk asks what no
 * record answers or never names `station`.
 */
export function recordWalkUpTo(params: {
	lot: Pick<StationLot, 'name' | 'lotFolder' | 'eventsFile' | 'worktree'>
	station: string
	step?: number
	round?: number
}): void {
	if (!(STATION_NAMES as readonly string[]).includes(params.station)) return
	recordWalkUntil({
		lot: params.lot,
		target: params,
		isTarget: function namesStation(next) {
			return isWalkTarget({ next, target: params })
		},
	})
}

/** Records, as `recordWalkUpTo` does, what the walk asks before the snapshot of `round`: the case takes it itself. */
export function recordWalkUpToSnapshot(params: {
	lot: Pick<StationLot, 'name' | 'lotFolder' | 'eventsFile' | 'worktree'>
	round: number
}): void {
	recordWalkUntil({
		lot: params.lot,
		target: { station: 'reviewer', round: params.round },
		isTarget: function namesSnapshot(next) {
			return next.kind === 'snapshot' && next.round === params.round
		},
	})
}

/** The walk's records until `isTarget` holds of its next, each move answered towards `target`. */
function recordWalkUntil(params: {
	lot: Pick<StationLot, 'name' | 'lotFolder' | 'eventsFile' | 'worktree'>
	target: { station: string; step?: number; round?: number }
	isTarget: (next: LotStatusStation) => boolean
}): void {
	const { lot, target } = params
	// a walk of three steps and three rounds asks for fewer than this many moves
	for (let move = 0; move < 60; move += 1) {
		const next = walkNextOf({ lot })
		if (next === null || params.isTarget(next)) return
		recordWalkMove({ lot, next, target, at: walkTimeOf({ lot, move }) })
	}
	throw new Error(`the walk never names ${target.station}`)
}

/**
 * `lot station <lot> <words>` (a start naming its `--step`) at `clock` of the test day, on the walk's shortest path: the
 * lot's effort set low (no test review), then `recordWalkUpTo` the station and step the words start.
 */
export function stationAtOnShortWalk(params: {
	lot: StationLot
	clock: string
	words: string[]
}): CommandResult {
	const { lot, words } = params
	const identity = join(lot.lotFolder, 'identity.json')
	const read = JSON.parse(readFileSync(identity, 'utf8')) as object
	// a published record is read-only
	chmodSync(identity, 0o644)
	writeFileSync(identity, JSON.stringify({ ...read, effort: { level: 'low', source: 'brief' } }))
	recordWalkUpTo({ lot, station: words[1], step: Number(words[words.indexOf('--step') + 1]) })
	return runLot({
		cwd: workplaceOf({ lot }),
		argv: ['station', lot.name, ...withRunToken({ lot, words })],
		now: new Date(timeOf(params.clock)),
	})
}

/** Whether a record of the lot's events is one `recordWalkUpTo` wrote (its run is named `walk-…`), not a case's own. */
export function isWalkRecord(record: Readonly<Record<string, unknown>>): boolean {
	return typeof record.run === 'string' && record.run.startsWith('walk-')
}

/** The events the lot's file holds past the walk's records: those a case's own calls wrote. */
export function caseEventsOf(lot: StationLot): LotEvent[] {
	return eventsOf(lot).filter(function isCaseEvent(event) {
		return !isWalkRecord(event)
	})
}

/** The walk's next of the lot now; null for a simulated lot. */
function walkNextOf(params: {
	lot: Pick<StationLot, 'name' | 'lotFolder' | 'eventsFile' | 'worktree'>
}): LotStatusStation | null {
	const { lotFolder } = params.lot
	const input = readLotStateInput({ lotFolder, registry: registryOfLotFolder(lotFolder) })
	if (input === undefined) throw new Error(`no lot at ${lotFolder}`)
	return readStationNext({ lotFolder, input })?.next ?? null
}

/** Whether the walk names the station asked, at its step and round when given. */
function isWalkTarget(params: {
	next: LotStatusStation
	target: { station: string; step?: number; round?: number }
}): boolean {
	const { next, target } = params
	return (
		(next.kind === 'station' || next.kind === 'running') &&
		next.station === target.station &&
		(target.step === undefined || next.step === target.step) &&
		(target.round === undefined || next.round === target.round)
	)
}

/** The time of walk move `move`: 09:00:00 of the test day plus four seconds a move, or the lot's last event if later. */
function walkTimeOf(params: {
	lot: Pick<StationLot, 'name' | 'lotFolder' | 'eventsFile' | 'worktree'>
	move: number
}): string {
	const clock = new Date(timeOf('09:00:00')).getTime() + 4000 * params.move
	const last = existsSync(params.lot.eventsFile)
		? Math.max(...walkEventsOf(params.lot).map((event) => Date.parse(event.at)))
		: Number.NEGATIVE_INFINITY
	return new Date(Math.max(clock, last)).toISOString()
}

/** One answer to the walk's next, at `at`: a station's run, the checks it names, or the snapshot of its round. */
function recordWalkMove(params: {
	lot: Pick<StationLot, 'name' | 'lotFolder' | 'eventsFile' | 'worktree'>
	next: LotStatusStation
	target: { station: string; step?: number; round?: number }
	at: string
}): void {
	const { lot, next, at } = params
	const run = `walk-${walkEventsOf(lot).length}`
	if (next.kind === 'snapshot' && next.round !== null)
		return writeWalkSnapshot({ lot, round: next.round, at })
	if (next.kind === 'check' && next.check !== null)
		return appendWalkEvents({
			lot,
			events: walkChecksOf(next.check).flatMap(function checkRun(check) {
				const common = { run: `${run}-${check}`, step: check, worktree: lot.worktree, by: 'cli' }
				return [
					eventOf({ id: `ev-${run}-${check}-start`, at, kind: 'step.start', ...common }),
					eventOf({ id: `ev-${run}-${check}-end`, at, kind: 'step.end', exit: 0, ...common }),
				]
			}),
		})
	if (next.kind !== 'station' || next.station === null)
		throw new Error(`the walk asks ${next.kind}: ${next.why}`)
	const common = {
		run,
		station: next.station,
		...(next.step !== null && { step: next.step }),
		...(next.round !== null && { round: next.round }),
	}
	const verdict = walkVerdictOf({ next, target: params.target })
	// a test review reads the tests of the last red, as a real one would
	const tests =
		next.station === 'test-reviewer'
			? walkEventsOf(lot)
					.filter((event) => event.kind === 'step.end' && event.step === 'tdd-red')
					.at(-1)?.tests
			: undefined
	appendWalkEvents({
		lot,
		events: [
			eventOf({ id: `ev-${run}-start`, at, kind: 'station.start', ...common }),
			eventOf({
				id: `ev-${run}-end`,
				at,
				kind: 'station.end',
				...common,
				...(verdict !== undefined && { verdict }),
				...(tests !== undefined && { tests }),
			}),
		],
	})
}

/** The events of the lot's file, read by the library. */
function walkEventsOf(
	lot: Pick<StationLot, 'name' | 'lotFolder' | 'eventsFile' | 'worktree'>,
): LotEvent[] {
	return readEvents({ file: lot.eventsFile }).events
}

/** The checks a walk's check names: the step's green and fast gate together, else the one check. */
function walkChecksOf(check: string): string[] {
	return check === 'tdd-green-and-gate-fast' ? ['tdd-green', 'gate-fast'] : [check]
}

/** The verdict a station of the walk ends with, so the walk goes on towards the station asked. */
function walkVerdictOf(params: {
	next: LotStatusStation
	target: { station: string; step?: number; round?: number }
}): string | undefined {
	const { next, target } = params
	const round = next.round ?? 0
	const fixAsked =
		(target.station === 'fixer' || target.station === 'adjudicator') && target.round === round
	if (next.station === 'reviewer')
		return fixAsked || (target.round !== undefined && target.round > round)
			? 'fix-then-repass'
			: 'approve'
	if (next.station === 'fixer')
		return target.station === 'adjudicator' && target.round === round ? 'disagreed' : 'fixed'
	if (next.station === 'independent-reviewer')
		return target.station === 'fixer' && target.round === undefined ? 'fix-then-repass' : 'approve'
	return next.station === 'test-reviewer' ? 'approve' : undefined
}

/** The walk's records appended to the lot's `events.jsonl`, under the lot's name. */
function appendWalkEvents(params: {
	lot: Pick<StationLot, 'name' | 'lotFolder' | 'eventsFile' | 'worktree'>
	events: LotEvent[]
}): void {
	const { lot } = params
	appendFileSync(
		lot.eventsFile,
		params.events.map((event) => `${JSON.stringify({ ...event, lot: lot.name })}\n`).join(''),
	)
}

/** The snapshot of a round as `lot snapshot` leaves it: its folder with one file, its deleted list, base and state at `at`. */
function writeWalkSnapshot(params: {
	lot: Pick<StationLot, 'name' | 'lotFolder' | 'eventsFile' | 'worktree'>
	round: number
	at: string
}): void {
	const { lotFolder } = params.lot
	const names = roundNames(params.round)
	mkdirSync(join(lotFolder, names.folder), { recursive: true })
	writeFileSync(join(lotFolder, names.folder, 'changed.ts'), 'export {}\n')
	writeFileSync(join(lotFolder, names.deleted), '')
	writeFileSync(join(lotFolder, names.base), `${SNAPSHOT_BASE_SHA}\n`)
	writeFileSync(
		join(lotFolder, names.state),
		`${JSON.stringify({ schema: 1, at: params.at, stateHash: SNAPSHOT_STATE_HASH })}\n`,
	)
}
