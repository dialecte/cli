/** A landed lot that reopens: the reopen transition, the ready mark a land appends, the reopen rounds (RW-1). */
import { basename, join } from 'node:path'

import { errorTextOf } from '../error-reason.ts'
import { pairRuns } from '../events/pair-runs.ts'
import { pairedKeyOf, startOf, startsByRun } from '../events/paired-key.ts'
import { readEvents } from '../events/read-events.ts'
import { SHORT_SHA_LENGTH } from '../gate-records/gate-records.constants.ts'
import { computeStateHash } from '../gate-records/state-hash.ts'
import { readLanding } from '../handover/land-record.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { approvedHeads } from '../landing/approved-heads.ts'
import { readLotLanding, repositoryOfLotFolder } from '../landing/lot-landing.ts'
import { readManifest } from '../package-json.ts'
import { readLateFixes } from '../review-rounds/late-fixes.ts'
import { snapshotRounds } from '../review-rounds/round-names.ts'
import { lotState } from './lot-state.ts'
import {
	READY_AGAIN_REASON,
	REOPEN_APPROVE_LINES,
	REOPEN_LINES,
	REOPEN_STATIONS,
} from './reopen-lot.constants.ts'
import { ABSENT_CHANGE_REQUEST_STATE } from './reopen-queue.constants.ts'
import { openReopenOf } from './reopen-state.ts'
import { STORE_FILES } from './store.constants.ts'
import { readTransitions } from './transitions.ts'

import type { LotEvent } from '../events/event.types.ts'
import type { PairedKey } from '../events/paired-key.types.ts'
import type { StationRequest } from '../events/station-event.types.ts'
import type { LandingRecord } from '../handover/land-lot.types.ts'
import type { HostAdapter } from '../host/host.types.ts'
import type { ReopenDecision } from './reopen-decision.types.ts'
import type { LotStateInput, Transition, TransitionDraft } from './store.types.ts'

/** The ready mark a landing appends after a reopen; undefined when the lot is not reopened. Pure. */
export function readyMarkOf(params: {
	transitions: readonly Transition[]
	head: string
	at: string
}): TransitionDraft | undefined {
	if (openReopenOf(params) === undefined) return undefined
	const last = params.transitions.at(-1)
	if (last === undefined) return undefined
	return {
		at: params.at,
		lot: last.lot,
		state: 'ready',
		position: last.position,
		cause: {
			kind: 'ready',
			by: 'engine',
			reason: fillMessage({
				template: READY_AGAIN_REASON,
				values: { head: params.head.slice(0, SHORT_SHA_LENGTH) },
			}),
		},
		question: null,
		simulated: false,
	}
}

/**
 * What a start does to a ready or reopened lot, read from files and git only (no host): the D2 table, nothing to
 * reopen, no change request, a lot merged by git. `at` is the time of the transition it would write.
 */
export function reopenOf(params: {
	request: StationRequest
	input: LotStateInput
	lotFolder: string
	steps: number
	at: string
}): ReopenDecision {
	const { request, input, lotFolder } = params
	if (request.phase !== 'start') return { kind: 'none' }
	const { station } = request
	const reason = request.fields.reopen
	const lot = input.identity.name
	const landing = readLanding({ lotFolder })
	if (typeof reason !== 'string') {
		const missing = reopensAt(station) && lotState(input).state === 'ready' && landing !== undefined
		return missing
			? refusedWith({ template: REOPEN_LINES.missing, values: { lot, station } })
			: { kind: 'none' }
	}
	if (!reopensAt(station))
		return refusedWith({
			template: REOPEN_LINES.notReopening,
			values: { station, stations: REOPEN_STATIONS.join(' or ') },
		})
	if (openReopenOf(input) !== undefined) return { kind: 'already' }
	const { state } = lotState(input)
	if (state !== 'ready')
		return refusedWith({ template: REOPEN_LINES.nothingToReopen, values: { lot, state } })
	const step = request.fields.step
	if (typeof step !== 'number') return refusedWith({ template: REOPEN_LINES.noStep, values: {} })
	if (step > params.steps)
		return refusedWith({
			template: REOPEN_LINES.stepRange,
			values: { step: String(step), steps: String(params.steps) },
		})
	if (landing === undefined)
		return refusedWith({ template: REOPEN_LINES.noChangeRequest, values: { lot } })
	// the landing is read in this checkout: over a package.json it cannot read, a merged lot would read as not merged
	const manifest = readManifest({ root: repositoryOfLotFolder(lotFolder) })
	if ('unread' in manifest)
		return refusedWith({
			template: REOPEN_LINES.mergeUnread,
			values: { lot, problem: manifest.unread.text },
		})
	const merge = mergedTipOf({ lotFolder })
	if ('unknown' in merge)
		return refusedWith({
			template: REOPEN_LINES.mergeUnknown,
			values: { lot, reason: merge.unknown },
		})
	if (merge.tip !== undefined)
		return refusedWith({
			template: REOPEN_LINES.merged,
			values: { lot, tip: merge.tip.slice(0, SHORT_SHA_LENGTH) },
		})
	return {
		kind: 'reopen',
		draft: reopenDraftOf({ ...params, landing, station, step, reason }),
		approvedHead: approvedHeads({ lotFolder, number: landing.number }).has(landing.head),
	}
}

/** A refusal of one line. */
function refusedWith(params: { template: string; values: Record<string, string> }): {
	kind: 'refused'
	lines: string[]
} {
	return { kind: 'refused', lines: [fillMessage(params)] }
}

/**
 * The tip the lot merged at as git reads it, no tip when it is not merged; `unknown`, with why, when the landing cannot
 * be read (a throw included).
 */
export function mergedTipOf(params: { lotFolder: string }): { tip?: string } | { unknown: string } {
	try {
		const landing = readLotLanding(params)
		if ('refusal' in landing) return { unknown: landing.refusal }
		const { state } = landing
		if (state.kind === 'unknown') return { unknown: state.reason }
		return state.kind === 'merged' ? { tip: state.tip } : {}
	} catch (error) {
		return { unknown: errorTextOf(error) }
	}
}

/** The reopen transition of a ready lot: working, placed at `step` of `station`, copying the landing it supersedes. */
function reopenDraftOf(params: {
	input: LotStateInput
	lotFolder: string
	steps: number
	at: string
	landing: LandingRecord
	station: string
	step: number
	reason: string
}): TransitionDraft {
	const { input, landing } = params
	const last = input.transitions.at(-1)
	return {
		at: params.at,
		lot: input.identity.name,
		state: 'working',
		position: {
			step: params.step,
			of: last?.position.of ?? params.steps,
			station: params.station,
			round: null,
		},
		cause: { kind: 'reopen', by: 'host', reason: params.reason },
		question: null,
		simulated: input.identity.simulated,
		reopened: {
			number: landing.number,
			url: landing.url,
			head: landing.head,
			landedAt: landing.at,
			round: Math.max(0, ...snapshotRounds(params.lotFolder)) + 1,
		},
	}
}

/**
 * The queue step: the change request taken back out of the queue as a draft (its line), left as it is when nothing can
 * merge it or it is a draft (its line, or none), refused when merged (exit 2) or when the host refuses (exit 1).
 */
export function dequeueForReopen(params: {
	host: HostAdapter
	worktree: string
	number: number
	lot: string
}): { line?: string } | { refusal: string; exitCode: 1 | 2 } {
	const { host, worktree, number } = params
	const read = host.readChangeRequest({ root: worktree, ref: String(number) })
	if (read !== undefined && 'refusal' in read) return queueRefusal({ number, reason: read.refusal })
	const values = { number: String(number) }
	if (read === undefined || read.state === 'closed')
		return {
			line: fillMessage({
				template: REOPEN_LINES.notQueued,
				values: { ...values, state: read?.state ?? ABSENT_CHANGE_REQUEST_STATE },
			}),
		}
	if (read.state === 'merged')
		return {
			refusal: fillMessage({
				template: REOPEN_LINES.merged,
				values: { lot: params.lot, tip: read.head.slice(0, SHORT_SHA_LENGTH) },
			}),
			exitCode: 2,
		}
	// a draft never joins the queue: auto-merge alone can queue it
	if (read.draft && !read.queued) return {}
	const queued = read.queued ? { queued: true } : host.readQueued({ root: worktree, number })
	if ('refusal' in queued) return queueRefusal({ number, reason: queued.refusal })
	const drafted = host.draftChangeRequest({
		root: worktree,
		number,
		queued: queued.queued,
		draft: read.draft,
	})
	if (drafted !== undefined) return queueRefusal({ number, reason: drafted.refusal })
	return {
		line: fillMessage({
			template: REOPEN_LINES.dequeued,
			values: { ...values, head: read.head.slice(0, SHORT_SHA_LENGTH) },
		}),
	}
}

/** The refusal of the host at the queue step: exit 1. */
function queueRefusal(params: { number: number; reason: string }): {
	refusal: string
	exitCode: 1
} {
	return {
		refusal: fillMessage({
			template: REOPEN_LINES.queueRefused,
			values: { number: String(params.number), reason: params.reason },
		}),
		exitCode: 1,
	}
}

/** Whether a start of `station` may reopen a lot. */
function reopensAt(station: string): boolean {
	return REOPEN_STATIONS.some((name) => name === station)
}

/**
 * Why `lot approve` refuses a reopened lot for want of a review of its head: the filled `reopened`, `noReview` or
 * `treeMoved` line; undefined when nothing stands in the way (a lot never reopened included).
 */
export function reopenReviewReasonOf(params: {
	lotFolder: string
	worktree: string
}): string | undefined {
	const { lotFolder, worktree } = params
	const transitions = readTransitions({ lotFolder })
	const lot = basename(lotFolder)
	const open = openReopenOf({ transitions })
	if (open !== undefined)
		return fillMessage({
			template: REOPEN_APPROVE_LINES.reopened,
			values: { lot, reason: open.cause.reason },
		})
	const reopen = transitions.filter((transition) => transition.cause.kind === 'reopen').at(-1)
	const round = reopen?.reopened?.round
	if (reopen === undefined || round === undefined) return undefined
	const { events, runs } = pairRuns({
		events: readEvents({ file: join(lotFolder, STORE_FILES.events) }).events,
	})
	const starts = startsByRun({ runs })
	const approvals = events
		.filter(
			(event) =>
				event.kind === 'station.end' && event.station === 'reviewer' && event.verdict === 'approve',
		)
		.map((end) => ({
			end,
			key: pairedKeyOf({ event: end, start: startOf({ starts, event: end }) }),
		}))
	if (!approvals.some(({ key }) => key.round !== undefined && key.round >= round)) {
		const roundless = roundlessApprovalOf({ approvals, at: reopen.at })
		return fillMessage({
			template:
				roundless === undefined
					? REOPEN_APPROVE_LINES.noReview
					: REOPEN_APPROVE_LINES.legacyEndNoRound,
			values: { lot, round: String(round), end: roundless?.id ?? '' },
		})
	}
	const late = readLateFixes({
		folder: lotFolder,
		root: worktree,
		stateHash: computeStateHash(worktree),
	})
	if (late.kind !== 'unverified' && late.kind !== 'not-checked') return undefined
	return fillMessage({
		template: REOPEN_APPROVE_LINES.treeMoved,
		values: { lot, round: String(late.round), next: String(late.round + 1) },
	})
}

/** The last approving reviewer end written at or after the reopen's time that names no round, on itself or its start. */
function roundlessApprovalOf(params: {
	approvals: readonly { end: LotEvent; key: PairedKey }[]
	at: string
}): LotEvent | undefined {
	const since = Date.parse(params.at)
	return params.approvals
		.filter(({ end, key }) => key.round === undefined && Date.parse(end.at) >= since)
		.at(-1)?.end
}
