/**
 * The Givens of the reopen tests (RW-1): a landed lot, and the raw records a reopened one holds (the reopen and ready
 * transitions, a review round, an approval). Every record is written raw, so a Given works on any base; a Given asserts
 * nothing and runs no verb the base may refuse. The one verb under test is each row's When.
 */
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { APPROVAL_LINE_SCHEMA } from '../src/commands/lot-approve.constants.ts'
import { runLotLand } from '../src/commands/lot-land.ts'
import { runLot } from '../src/commands/lot.ts'
import { SHORT_SHA_LENGTH } from '../src/lib/gate-records/gate-records.constants.ts'
import { computeStateHash } from '../src/lib/gate-records/state-hash.ts'
import { LANDING_FILE } from '../src/lib/handover/land-lot.constants.ts'
import { readLanding } from '../src/lib/handover/land-record.ts'
import { fillMessage } from '../src/lib/knowledge/standard/fill-message.ts'
import { roundNames, snapshotRounds } from '../src/lib/review-rounds/round-names.ts'
import { READY_AGAIN_REASON } from '../src/lib/store/reopen-lot.constants.ts'
import { STORE_FILES } from '../src/lib/store/store.constants.ts'
import { appendTransition } from '../src/lib/store/transitions.ts'
import { recordingHost } from './land-lot.ts'
import { readyLot } from './landed-status-lot.ts'
import { commitOwn, startedLotOf } from './landing-lot.ts'
import { commitIn, headOf } from './landing-repository.ts'
import { LOT_MESSAGE, LOT_NAME } from './lot-describe.constants.ts'
import {
	APPROVER,
	CHANGED_TEXT,
	GIVEN_TIME,
	LANDED_AT,
	LANDED_HEAD,
	LANDED_NUMBER,
	LANDED_URL,
	LOT_BASE,
	MERGE_QUEUE,
	REOPEN_REASON,
	REVIEWER_RUN_PREFIX,
	REVIEWER_SPAN_MS,
	STARTED_OWN_FILE,
} from './reopen-lot.constants.ts'
import { eventOf } from './report-events.ts'
import { git } from './scratch-repository.ts'
import { STEP_EVENTS_CLI } from './station-records-workspace.constants.ts'
import { EARLIER_TIME } from './store-records.constants.ts'
import { entryOf, identityOf, transitionOf } from './store-records.ts'

import type { CommandResult } from '../src/lib/command-result.types.ts'
import type { StoreEntry } from '../src/lib/handover/handover.types.ts'
import type { ChangeRequest, ChangeRequestChecks } from '../src/lib/host/host.types.ts'
import type { StationRecords, TimelineEntry } from '../src/lib/store/next-station.types.ts'
import type { ReopenedReport } from '../src/lib/store/reopen-lot.types.ts'
import type { LotStateInput, Transition, TransitionDraft } from '../src/lib/store/store.types.ts'
import type { RecordingHost } from './land-lot.types.ts'
import type { ReadyLot } from './landed-status-lot.types.ts'
import type { LandingLot } from './landing-lot.types.ts'
import type {
	LandedStartedLot,
	LotFolder,
	ReopenHostParams,
	StartInParams,
	WalkMove,
	WalkRecordsParams,
	WriteReopenParams,
	WriteRoundParams,
} from './reopen-lot.types.ts'

/** A CI-first ready lot: a linked worktree, its entry pending, its `landing.json` at change request #7 at HEAD. */
export function reopenableLot(): ReadyLot {
	return readyLot()
}

/**
 * A lot started by `lot start`, one commit of its own, landed through a real `lot land` with one recording host (kept):
 * its change request #7 opened, its head pushed. The caller restores the environment (`vi.unstubAllEnvs`).
 */
export function landedStartedLot(): LandedStartedLot {
	const lot = startedLotOf()
	commitOwn({ lot, file: STARTED_OWN_FILE })
	const recording = recordingHost()
	const landed = runLotLand({
		cwd: lot.workspace.repository,
		argv: [lot.name],
		host: recording.host,
	})
	if (landed.exitCode !== 0) throw new Error(`the Given's first land refused: ${landed.output}`)
	return { lot, recording, head: headOf(lot.worktree) }
}

/** A commit of `file` (`text` when given) in the lot's worktree; the commit. */
export function commitChange(params: {
	lot: { worktree: string }
	file: string
	text?: string
}): string {
	return commitIn({
		root: params.lot.worktree,
		files: { [params.file]: params.text ?? CHANGED_TEXT },
		message: `fix(x): change ${params.file}`,
	})
}

/** The tip of the lot's branch on origin. */
export function originTipOf(lot: LandingLot): string {
	return git({
		root: lot.workspace.repository,
		args: ['ls-remote', lot.repository.origin, `refs/heads/${lot.branch}`],
	})
		.split('\t')[0]
		.trim()
}

/** The reopen transition a lot of the pure rows (or a landed lot) holds, as the design's section 3.1 gives it. */
function reopenDraftOf(params: {
	last: Transition | undefined
	at: string
	reason: string
	round: number
	landing: { number: number; url: string; head: string; landedAt: string }
	step: number
	station: string
}): TransitionDraft {
	const { last } = params
	return {
		at: params.at,
		lot: last?.lot ?? '',
		state: 'working',
		position: {
			step: params.step,
			of: last?.position.of ?? 1,
			station: params.station,
			round: null,
		},
		cause: { kind: 'reopen', by: 'host', reason: params.reason },
		question: null,
		simulated: last?.simulated ?? false,
		reopened: { ...params.landing, round: params.round },
	}
}

/** A numbered reopen transition of the pure rows, naming change request #7 landed at `LANDED_HEAD`. */
export function reopenTransitionOf(params: {
	seq: number
	at: string
	reason?: string
	round?: number
}): Transition {
	return {
		seq: params.seq,
		...reopenDraftOf({
			last: transitionOf({ seq: 1 }),
			at: params.at,
			reason: params.reason ?? REOPEN_REASON,
			round: params.round ?? 1,
			landing: { number: LANDED_NUMBER, url: LANDED_URL, head: LANDED_HEAD, landedAt: LANDED_AT },
			step: 1,
			station: 'test-writer',
		}),
	}
}

/** A numbered ready mark of the pure rows, as a land after a reopen writes it. */
export function readyMarkTransitionOf(params: { seq: number; at: string }): Transition {
	return transitionOf({ seq: params.seq, state: 'ready', kind: 'ready', at: params.at })
}

/** What `lotState` is to report of a reopen transition: the key `reopened` holds. */
export function reopenedReportOf(reopen: Transition): ReopenedReport {
	const { reopened } = reopen
	if (reopened === undefined) throw new Error('the transition is no reopen')
	return {
		at: reopen.at,
		reason: reopen.cause.reason,
		number: reopened.number,
		head: reopened.head,
		round: reopened.round,
	}
}

/** The input `lotState` takes for a lot with `transitions`: its entry, and its landed fact when given. */
export function stateInputOf(params: {
	transitions: Transition[]
	entry?: StoreEntry['state']
	landed?: { tip: string }
}): LotStateInput {
	return {
		identity: identityOf(),
		transitions: params.transitions,
		answers: [],
		registryEntry:
			params.entry === undefined
				? undefined
				: entryOf({ state: params.entry, written: EARLIER_TIME }),
		abandonedMarker: undefined,
		runMarker: undefined,
		...(params.landed !== undefined && { landed: params.landed }),
	}
}

/** Appends the reopen transition (the lot's `landing.json` is the superseded landing); the transition. */
export function writeReopen(params: WriteReopenParams): Transition {
	const { lotFolder } = params.lot
	const landing = readLanding({ lotFolder })
	if (landing === undefined) throw new Error(`the lot ${lotFolder} holds no landing to reopen`)
	const round = params.round ?? Math.max(0, ...snapshotRounds(lotFolder)) + 1
	return appendTransition({
		lotFolder,
		next: function reopenTransition({ last }) {
			return reopenDraftOf({
				last,
				at: params.at ?? GIVEN_TIME,
				reason: params.reason ?? REOPEN_REASON,
				round,
				landing: {
					number: landing.number,
					url: landing.url,
					head: landing.head,
					landedAt: landing.at,
				},
				step: params.step ?? 1,
				station: params.station ?? 'test-writer',
			})
		},
	})
}

/**
 * Appends the ready mark a land writes after a reopen (state `ready`, cause `ready` by the engine, the position kept);
 * its reason names `head` (the worktree's HEAD, else the landing's head, when left out).
 */
export function writeReadyMark(params: {
	lot: LotFolder & { worktree?: string }
	head?: string
	at?: string
}): Transition {
	const { lotFolder, worktree } = params.lot
	const head =
		params.head ??
		(worktree === undefined ? (readLanding({ lotFolder })?.head ?? '') : headOf(worktree))
	return appendTransition({
		lotFolder,
		next: function readyMark({ last }) {
			return {
				at: params.at ?? GIVEN_TIME,
				lot: last?.lot ?? '',
				state: 'ready',
				position: last?.position ?? { step: 0, of: 1, station: null, round: null },
				cause: {
					kind: 'ready',
					by: 'engine',
					reason: fillMessage({
						template: READY_AGAIN_REASON,
						values: { head: head.slice(0, SHORT_SHA_LENGTH) },
					}),
				},
				question: null,
				simulated: last?.simulated ?? false,
			}
		},
	})
}

/**
 * The snapshot of round `round` as `lot snapshot` leaves it, written raw: `round-<r>/` (empty), `.state` holding the
 * worktree's state hash now, `.deleted`, and `.base` the worktree's HEAD now; with a `verdict`, the round's reviewer
 * start and end appended to `events.jsonl`. It never runs `lot snapshot`, so no cap refuses a Given.
 */
export function writeRound(params: WriteRoundParams): void {
	const { lotFolder, worktree } = params.lot
	const at = params.at ?? GIVEN_TIME
	const names = roundNames(params.round)
	mkdirSync(join(lotFolder, names.folder), { recursive: true })
	writeFileSync(join(lotFolder, names.deleted), '')
	writeFileSync(join(lotFolder, names.base), `${headOf(worktree)}\n`)
	const stateHash = computeStateHash(worktree)
	writeFileSync(join(lotFolder, names.state), `${JSON.stringify({ schema: 1, at, stateHash })}\n`)
	if (params.verdict === undefined) return
	const run = `${REVIEWER_RUN_PREFIX}${params.round}`
	const common = {
		lot: params.lot.name ?? LOT_NAME,
		run,
		station: 'reviewer',
		round: params.round,
		worktreeCli: STEP_EVENTS_CLI,
	}
	const events = [
		eventOf({ id: `ev-${run}-start`, at, kind: 'station.start', ...common }),
		eventOf({
			id: `ev-${run}-end`,
			at: new Date(Date.parse(at) + REVIEWER_SPAN_MS).toISOString(),
			kind: 'station.end',
			verdict: params.verdict,
			stateHash,
			...common,
		}),
	]
	appendFileSync(
		join(lotFolder, STORE_FILES.events),
		events.map((event) => `${JSON.stringify(event)}\n`).join(''),
	)
}

/** Appends one `approvals.jsonl` line: `by` approved `head` of change request #7. */
export function writeApproval(params: {
	lot: LotFolder
	head: string
	by?: string
	at?: string
}): void {
	appendFileSync(
		join(params.lot.lotFolder, STORE_FILES.approvals),
		`${JSON.stringify({
			schema: APPROVAL_LINE_SCHEMA,
			at: params.at ?? GIVEN_TIME,
			by: params.by ?? APPROVER,
			number: LANDED_NUMBER,
			head: params.head,
		})}\n`,
	)
}

/** `landing.json` rewritten at `head`, as a land that rebased and pushed writes it (the rest kept). */
export function rewriteLandingHead(params: { lot: LotFolder; head: string }): void {
	const file = join(params.lot.lotFolder, LANDING_FILE)
	const landing = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>
	writeFileSync(file, JSON.stringify({ ...landing, head: params.head }))
}

/** `lot station <lot> <words>` run from the lot's linked worktree (never through `station()`: it makes `.git` a folder). */
export function startIn(params: StartInParams): CommandResult {
	return runLot({
		cwd: params.lot.worktree,
		argv: ['station', params.lot.name ?? LOT_NAME, ...params.words],
		now: params.now,
		host: params.host,
	})
}

/** Change request #7 of the landed lot, open and a draft not queued unless said. */
export function changeRequestOf(params: {
	head: string
	state?: ChangeRequest['state']
	draft?: boolean
	queued?: boolean
}): ChangeRequest {
	return {
		number: LANDED_NUMBER,
		url: LANDED_URL,
		title: LOT_MESSAGE,
		body: '',
		state: params.state ?? 'open',
		draft: params.draft ?? true,
		queued: params.queued ?? false,
		head: params.head,
		base: LOT_BASE,
	}
}

/** The checks of the head: `ci-ok` passed. */
export function greenChecksOf(head: string): ChangeRequestChecks {
	return {
		head,
		state: 'green',
		failing: [],
		pending: [],
		checks: [{ name: 'ci-ok', outcome: 'passed', run: '111' }],
	}
}

/**
 * A recording host holding change request #7 as given (`changeRequestOf`). `approvable`: it also answers the reads
 * `lot approve` makes (green checks on the head, the merge queue kind).
 */
export function reopenHost(params: ReopenHostParams): RecordingHost {
	return recordingHost({
		existing: changeRequestOf(params),
		...(params.approvable === true && {
			checks: greenChecksOf(params.head),
			queueKind: MERGE_QUEUE,
		}),
		...(params.refusals !== undefined && { refusals: params.refusals }),
	})
}

/** The `StationRecords` of a pure walk row: a CI-first working lot of one step, a timeline from `moves`, `over` on top. */
export function walkRecords(params: WalkRecordsParams = {}): StationRecords {
	const { moves, timeline, ...over } = params
	return {
		state: 'working',
		openQuestion: null,
		steps: 1,
		effort: 'high',
		flow: 'ci-first',
		producer: true,
		registered: false,
		checks: 'events',
		worktreeRecords: false,
		beyondCap: [],
		timeline: timeline ?? timelineOf(moves ?? []),
		...over,
	}
}

/** The timeline of `moves` in order, each at its own minute of the given time's day. */
function timelineOf(moves: WalkMove[]): TimelineEntry[] {
	return moves.flatMap(function entriesOf(move, index): TimelineEntry[] {
		const at = new Date(Date.parse(GIVEN_TIME) + index * 60_000).toISOString()
		if ('snapshot' in move) return [{ kind: 'snapshot', round: move.snapshot }]
		if ('check' in move)
			return [{ kind: 'check', check: move.check, passed: move.passed ?? true, throwaway: false }]
		const run = `run-${index}`
		const position = {
			...(move.step === undefined ? {} : { step: move.step }),
			...(move.round === undefined ? {} : { round: move.round }),
		}
		return [
			{ kind: 'station.start', run, station: move.station, at, ...position },
			{
				kind: 'station.end',
				run,
				station: move.station,
				...position,
				...(move.verdict === undefined ? {} : { verdict: move.verdict }),
			},
		]
	})
}
