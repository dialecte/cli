/**
 * `orchestrate turn-input`: one document for one turn of a role. The handed files and the queue are read first, then
 * git, then the host; the first fault is the whole answer, and nothing is written.
 */
import { readFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

import { sha256Of } from '../lib/corpus/corpus-lock.ts'
import { errorTextOf } from '../lib/error-reason.ts'
import { findBaseBranchRef } from '../lib/gate/gate-base.ts'
import { readGit } from '../lib/git.ts'
import { readStoreEntries } from '../lib/handover/handover-store-read.ts'
import { readStartDiskFree } from '../lib/heavy/disk-floor.ts'
import { readMachineLoad } from '../lib/heavy/machine-load.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { gatherChangeRequests } from '../lib/orchestrator/gather-change-requests.ts'
import { readPersonQueue } from '../lib/orchestrator/read-person-queue.ts'
import { turnInputLinesOf } from '../lib/orchestrator/turn-input.ts'
import { readPackageJson } from '../lib/package-json.ts'
import { textOf } from '../lib/print/print.ts'
import { workTreeTopOf } from '../lib/review-rounds/worktree-state.ts'
import { isOpenRealLot, readCheckedLotState } from '../lib/store/lot-records.ts'
import { listLotFolderNames, locateStore } from '../lib/store/store-folder.ts'
import { lotStatusOfInput } from './lot-status.ts'
import { LINE_FORM_REASONS } from './orchestrate-line-readiness.constants.ts'
import { lineReadinessOf } from './orchestrate-line-readiness.ts'
import { PERSON_LINES_TEXTS } from './orchestrate-person-lines.constants.ts'
import { TURN_INPUT_COMMIT_COUNT, TURN_INPUT_REFUSALS } from './orchestrate-turn-input.constants.ts'

import type { CommandResult } from '../lib/command-result.types.ts'
import type { PersonQueueEntry, PersonQueueRead } from '../lib/orchestrator/person-queue.types.ts'
import type {
	TurnFacts,
	TurnLot,
	TurnReadiness,
	TurnText,
	TurnWaitingEntry,
} from '../lib/orchestrator/turn-input.types.ts'
import type {
	HandedFile,
	OrchestrateTurnInputParams,
	TurnInputFault,
} from './orchestrate-turn-input.types.ts'

/** The document of the turn, exit 0; else the first fault alone: exit 2 for a file, exit 1 for git or the host. */
export function orchestrateTurnInput(params: OrchestrateTurnInputParams): CommandResult {
	const texts = handedTextsOf(params)
	if ('fault' in texts) return refused({ exitCode: 2, reason: texts.fault })
	const queue = queueOf(params)
	if (queue !== undefined && 'fault' in queue) return refused({ exitCode: 2, reason: queue.fault })
	try {
		return documentAnswer({ run: params, texts: texts.texts, queue })
	} catch (error) {
		return refused({ exitCode: 1, reason: errorTextOf(error) })
	}
}

function refused(params: { exitCode: 1 | 2; reason: string }): CommandResult {
	return { exitCode: params.exitCode, output: textOf([params.reason]) }
}

/** What git and the host say, then the document. */
function documentAnswer(params: {
	run: OrchestrateTurnInputParams
	texts: readonly TurnText[]
	queue: PersonQueueRead | undefined
}): CommandResult {
	const { run, texts, queue } = params
	const { role, host } = run
	// every read is of the whole work tree, whichever folder of it was named
	const root = workTreeTopOf(run.root)
	if (root === undefined) {
		const values = { repository: run.root }
		const reason = fillMessage({ template: TURN_INPUT_REFUSALS.noRepository, values })
		return refused({ exitCode: 1, reason })
	}
	const base = findBaseBranchRef({ root, packageJson: readPackageJson(root) })
	if ('refusal' in base) return refused({ exitCode: 1, reason: base.refusal })
	const head = readGit({ root, args: ['rev-parse', 'HEAD'] }).trim()
	const commits = commitsOf({ root, ref: base.ref })
	const gathered = gatherChangeRequests({ root, host })
	if ('refusal' in gathered) return refused({ exitCode: 1, reason: gathered.refusal })
	const facts: TurnFacts = {
		repository: gathered.repository,
		head,
		at: run.now.toISOString(),
		changeRequests: gathered.changeRequests,
		commits,
		lots: openLotsOf({ root }),
		waiting: queue === undefined ? undefined : waitingOf({ queue, host }),
		machine: {
			load: readMachineLoad({ seams: run.machine }).load,
			diskFree: readStartDiskFree({ path: root }),
		},
	}
	return { exitCode: 0, output: textOf(turnInputLinesOf({ role, texts, facts })) }
}

/** The newest commits of the base ref, each as its short hash and subject. */
function commitsOf(params: { root: string; ref: string }): readonly string[] {
	const count = `-${TURN_INPUT_COMMIT_COUNT}`
	// a configured signature check would add its own lines among the commits
	const args = ['log', count, '--no-show-signature', '--format=%h %s', params.ref, '--']
	return readGit({ root: params.root, args }).split('\n').filter(Boolean)
}

/** What arrived, the rules, then the notes in the order given; or the first fault. */
function handedTextsOf(
	params: OrchestrateTurnInputParams,
): { texts: readonly TurnText[] } | TurnInputFault {
	const { cwd } = params
	const handed: readonly HandedFile[] = [
		{ part: 'arrived', file: params.arrived },
		{ part: 'rules', file: params.rules },
		...params.notes.map((file): HandedFile => ({ part: 'notes', file })),
	]
	const texts: TurnText[] = []
	for (const { part, file } of handed) {
		const read = handedTextOf({ cwd, part, file })
		if ('fault' in read) return read
		texts.push(read)
	}
	return { texts }
}

/** One handed file: its text and the hash of its bytes, when it is a text file that holds something. */
function handedTextOf(params: HandedFile & { cwd: string }): TurnText | TurnInputFault {
	const { cwd, part, file } = params
	const path = resolve(cwd, file)
	function faultOf(why: string): TurnInputFault {
		const values = { option: part, path, why }
		return { fault: fillMessage({ template: TURN_INPUT_REFUSALS.file, values }) }
	}
	let bytes: Buffer
	try {
		bytes = readFileSync(path)
	} catch {
		return faultOf(TURN_INPUT_REFUSALS.unreadable)
	}
	if (bytes.length === 0) return faultOf(TURN_INPUT_REFUSALS.empty)
	const text = decodedOf(bytes)
	if (text === undefined) return faultOf(TURN_INPUT_REFUSALS.notText)
	return { part, name: basename(path), hash: sha256Of(bytes), text }
}

/** The text of the bytes; undefined when they are no UTF-8 or hold a null byte. */
function decodedOf(bytes: Buffer): string | undefined {
	if (bytes.includes(0)) return undefined
	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
	} catch {
		return undefined
	}
}

/** The queue when one is given; a file that is missing or has another shape is a fault. */
function queueOf(params: OrchestrateTurnInputParams): PersonQueueRead | TurnInputFault | undefined {
	if (params.queue === undefined) return undefined
	const queue = resolve(params.cwd, params.queue)
	const read = readPersonQueue({ file: queue })
	const why = fileFaultOf(read)
	if (why === undefined) return read
	return {
		fault: fillMessage({ template: PERSON_LINES_TEXTS.fileRefused, values: { queue, why } }),
	}
}

/** Why the queue file is refused as a whole; undefined when only lines of it may be damaged. */
function fileFaultOf(read: PersonQueueRead): string | undefined {
	if (read.outcome === 'missing') return PERSON_LINES_TEXTS.noSuchFile
	const fault = read.damaged.find(
		({ code }) =>
			code === 'shape-missing' || code === 'shape-unknown' || code === 'queue-unreadable',
	)
	if (fault === undefined) return undefined
	return fault.code === 'shape-missing' ? PERSON_LINES_TEXTS.notShapeLine : fault.message
}

function waitingOf(params: {
	queue: PersonQueueRead
	host: OrchestrateTurnInputParams['host']
}): NonNullable<TurnFacts['waiting']> {
	const { queue, host } = params
	const entries = queue.drivers
		.flatMap((driver) => driver.entries)
		.map((entry) => waitingEntryOf({ entry, host }))
	return { entries, unread: queue.damaged.length }
}

function waitingEntryOf(params: {
	entry: PersonQueueEntry
	host: OrchestrateTurnInputParams['host']
}): TurnWaitingEntry {
	const { lot, kind, text, since } = params.entry
	const readiness = kind === 'line' ? readinessOf({ text, host: params.host }) : null
	return { lot, kind, text, since, readiness }
}

/** The reader's answer; a line without its `cd` is said to be unread, not refused. */
function readinessOf(params: {
	text: string
	host: OrchestrateTurnInputParams['host']
}): TurnReadiness {
	const { state, reasons } = lineReadinessOf(params)
	const word = reasons[0] === LINE_FORM_REASONS.noCd ? 'form not read' : state
	return { word, reasons }
}

/** The open lots of this repository's store, and those whose records cannot be read. */
function openLotsOf(params: { root: string }): readonly TurnLot[] {
	const location = locateStore({ from: params.root })
	if (location === undefined) return []
	const { store, registry } = location
	const entries = readStoreEntries(registry)
	return listLotFolderNames({ store }).flatMap(function openLotOf(name): TurnLot[] {
		const lotFolder = join(store, name)
		const checked = readCheckedLotState({ lotFolder, registry, entries })
		if (checked === undefined) return []
		if ('damage' in checked)
			return checked.identity?.simulated === true ? [] : [{ name, damaged: true }]
		if (!isOpenRealLot(checked.input)) return []
		const { input, keep } = checked
		const status = lotStatusOfInput({ input, keep, lotFolder, entries })
		const { lot, state, next, worktree } = status
		return [{ name: lot, state, next, worktree }]
	})
}
