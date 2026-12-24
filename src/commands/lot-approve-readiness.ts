/**
 * What `lot approve` would refuse, read once for both verbs: `lot approve` refuses on it before anything is recorded, and
 * `lot review`'s approve line prints it, so the two give the same reasons. It writes nothing; it reads the lot's records,
 * git, and the host (the queue kind for a lot queued alone, a stacked lot's parent and the host's stacks).
 */
import { prepareChangeRequest } from '../lib/change-request/change-request-sources.ts'
import { readSentBody } from '../lib/change-request/send-with-record.ts'
import { renderChangeRequest } from '../lib/change-request/sent-body.ts'
import { approvalDesignOf } from '../lib/design/design-gate.ts'
import { SHORT_SHA_LENGTH } from '../lib/gate-records/gate-records.constants.ts'
import { readGit } from '../lib/git.ts'
import { stackQueueOf, stackRouteOf } from '../lib/handover/stack-queue.ts'
import { hostNounsOf } from '../lib/host/select-host.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { ciOkGreenOf } from '../lib/landing/ci-ok.ts'
import { REQUIRED_CHECK_JOB } from '../lib/landing/flow.constants.ts'
import { openBlockingFindings } from '../lib/review-rounds/review-record.ts'
import { stationOrderEvidenceRefusalOf } from '../lib/store/station-order-evidence.ts'
import { testEvidenceRefusalOf } from '../lib/tdd/test-evidence.ts'
import { wiringLinesOf } from '../lib/wiring/wiring-lines.ts'
import { wiringLotFaultsOf } from '../lib/wiring/wiring-reads.ts'
import { commitFirstReasonOf } from '../lib/worktree/uncommitted.ts'
import { APPROVABLE_STATES, LOT_APPROVE_LINES } from './lot-approve.constants.ts'

import type { StackRoute } from '../lib/handover/stack-queue.types.ts'
import type {
	ChangeRequest,
	ChangeRequestChecks,
	HostAdapter,
	HostRefusal,
} from '../lib/host/host.types.ts'
import type { ApprovalReadiness, QueueRead, ReopenRead } from './lot-approve.types.ts'
import type { LotPlace } from './lot-describe.types.ts'

/**
 * Whether `lot approve` would approve the lot now: every reason it would refuse, or the route and the queue kind it
 * goes on with. A worktree holding a change not committed is the only reason (for a lot still at work), as is a refused
 * checks read; else the reasons of `approvalRefusals` (the queue kind read once for a lot queued alone), then the stack
 * route's (`stackRouteOf`, and `stackQueueOf` for a stacked lot), then the text's: it renders over the live body,
 * checked only once the route stands (the render reads the same stack record).
 *
 * @intent tell, once for lot approve and lot review, what stands between a lot and its approval
 * @internal
 */
export function approvalReadinessOf(params: {
	host: HostAdapter
	place: LotPlace
	changeRequest: ChangeRequest
	/** The checks the host answered, or its refusal of the read. */
	checks: ChangeRequestChecks | HostRefusal
	landed: string
	/** The reopen check, read by the caller (`lot approve`'s pre-host check, or `lot review` through the same reader). */
	reopenRead: ReopenRead
}): ApprovalReadiness {
	const { host, place, changeRequest, checks } = params
	// the records are read against HEAD: a worktree holding a change not committed is the one reason (of a lot still at
	// work; a lot no longer at work gives its own reasons below, as `lot approve` refuses it before this check)
	const uncommitted = APPROVABLE_STATES.includes(place.state)
		? commitFirstReasonOf({ lot: place.lot, worktree: place.worktree })
		: undefined
	if (uncommitted !== undefined) return { reasons: [uncommitted] }
	if ('refusal' in checks) return { reasons: [checks.refusal] }
	// the route first: the queue kind is read for a lot queued alone only
	const route = stackRouteOf({ lot: place.lot, lotFolder: place.lotFolder, changeRequest })
	const queue = queueReadOf({ host, place, changeRequest, route })
	const refusals = approvalRefusals({
		place,
		changeRequest,
		checks,
		landed: params.landed,
		queue,
		reopenRead: params.reopenRead,
	})
	// a route that does not stand leaves the text unchecked: the render reads the same stack record
	if ('refusal' in route) {
		const [first, ...rest] = refusals
		return { reasons: first === undefined ? [route.refusal] : [first, ...rest, route.refusal] }
	}
	return readinessOf({
		reasons: [
			...refusals,
			...stackReasons({ host, place, route }),
			...renderReasons({ place, changeRequest }),
		],
		route,
		queue,
	})
}

/** The reasons of a lot whose route stands, when there is one; else the route and the queue kind it goes on with. */
function readinessOf(params: {
	reasons: readonly string[]
	route: Exclude<StackRoute, { refusal: string }>
	queue: QueueRead
}): ApprovalReadiness {
	const [first, ...rest] = params.reasons
	return first === undefined
		? { route: params.route, queue: params.queue }
		: { reasons: [first, ...rest] }
}

/** Why a stacked lot cannot queue now (`stackQueueOf`): its parent missing, merged or not queued, or no stacks. */
function stackReasons(params: {
	host: HostAdapter
	place: LotPlace
	route: Exclude<StackRoute, { refusal: string }>
}): string[] {
	const { place, route } = params
	if (route.route === 'single') return []
	const refused = stackQueueOf({
		lot: place.lot,
		worktree: place.worktree,
		host: params.host,
		stacked: route,
	})
	return refused === undefined ? [] : [refused.refusal]
}

/**
 * Why the change request's text cannot be sent: the records do not render, the sent record cannot be read, or the live
 * body holds a line the render would drop.
 */
function renderReasons(params: { place: LotPlace; changeRequest: ChangeRequest }): string[] {
	const prepared = prepareChangeRequest({ ...params.place, templateRefs: ['HEAD'] })
	if ('refusal' in prepared) return [prepared.refusal]
	const record = readSentBody({
		lotFolder: params.place.lotFolder,
		changeRequest: params.changeRequest.number,
	})
	if ('refusal' in record) return [record.refusal]
	const text = renderChangeRequest({
		...prepared,
		current: params.changeRequest.body,
		sent: record.sent,
	})
	return 'refusal' in text ? [text.refusal] : []
}

/**
 * Why `lot approve` would refuse the lot now: the lot is no longer at work, its change request is not open or not at the
 * head the lot landed, its checks are not green on that head, a failing test is on its tests record, its walk still asks
 * for a step station, or a finding other than a nit is open; none when it
 * would approve.
 *
 * @intent tell what stands between a lot and its approval
 * @internal
 */
export function approvalRefusals(params: {
	place: LotPlace
	changeRequest: ChangeRequest
	checks: ChangeRequestChecks
	landed: string
	/** The queue the host offers the change request (`readQueueKind`); undefined when not read (a stacked lot). */
	queue: QueueRead
	/** The reopen check, read by the caller. */
	reopenRead: ReopenRead
}): string[] {
	const { place, changeRequest } = params
	return [
		...(APPROVABLE_STATES.includes(place.state)
			? []
			: [
					fillMessage({
						template: LOT_APPROVE_LINES.lotNotApprovable,
						values: { state: place.state },
					}),
				]),
		...(changeRequest.state === 'open'
			? []
			: [
					fillMessage({
						template: LOT_APPROVE_LINES.notOpen,
						values: {
							...hostNounsOf({ root: place.worktree }),
							number: String(changeRequest.number),
							state: changeRequest.state,
						},
					}),
				]),
		...reopenReasons(params),
		...headReasons(params),
		...worktreeReasons(params),
		...checksReasons(params),
		...testEvidenceReasons({ place }),
		...stationOrderReasons({ place }),
		...blockingReasons({ folder: place.lotFolder }),
		...designReasons({ place }),
		...wiringReasons({ place, landed: params.landed }),
		...queueReasons(params),
	]
}

/** The reason a reopened lot is not approved yet (its line, as `lot approve` gives it); none otherwise. */
function reopenReasons(params: { reopenRead: ReopenRead }): string[] {
	const { reason } = params.reopenRead
	return reason === undefined ? [] : [reason]
}

/**
 * The queue the host offers the change request, read once for a lot on the single route (a stacked lot merges through
 * the host's stack tool, never auto-merge, so its kind is not read); undefined for any other route.
 */
function queueReadOf(params: {
	host: HostAdapter
	place: LotPlace
	changeRequest: ChangeRequest
	route: StackRoute
}): QueueRead {
	if (!('route' in params.route) || params.route.route !== 'single') return undefined
	return params.host.readQueueKind({
		root: params.place.worktree,
		number: params.changeRequest.number,
	})
}

/** Why the change request cannot be queued: the host offers no queue for it; none for a refused or unread kind. */
function queueReasons(params: { place: LotPlace; queue: QueueRead }): string[] {
	const { queue } = params
	if (queue === undefined || 'refusal' in queue || queue.kind !== 'none') return []
	return [
		fillMessage({
			template: LOT_APPROVE_LINES.noQueue,
			values: hostNounsOf({ root: params.place.worktree }),
		}),
	]
}

/**
 * The lot's design when it does not let the lot go on, as one reason (DESIGN-GATE section 3): read at the lot base its
 * worktree resolves; none for a lot whose design is approved, waived or not needed.
 */
function designReasons(params: { place: LotPlace }): string[] {
	const { place } = params
	const design = approvalDesignOf({ lotFolder: place.lotFolder, worktree: place.worktree })
	return design === undefined ? [] : [design.reason]
}

/**
 * Every wiring fault of the stored brief against the lot's table (D5), the old exports read at the landed head: one
 * reason each, worded by the route `lot approve` takes. None for a lot with no table to read.
 */
function wiringReasons(params: { place: LotPlace; landed: string }): string[] {
	const { place } = params
	return wiringLinesOf({
		faults: wiringLotFaultsOf({ lotFolder: place.lotFolder, head: params.landed }),
		verb: 'approve',
		lot: place.lot,
	})
}

/** Why the change request's head is not the one approved: it is not the head the lot landed. */
function headReasons(params: {
	place: LotPlace
	changeRequest: ChangeRequest
	landed: string
}): string[] {
	const { changeRequest, landed } = params
	if (changeRequest.head === landed) return []
	return [
		fillMessage({
			template: LOT_APPROVE_LINES.headElsewhere,
			values: {
				...hostNounsOf({ root: params.place.worktree }),
				number: String(changeRequest.number),
				pushed: changeRequest.head.slice(0, SHORT_SHA_LENGTH),
				landed: landed.slice(0, SHORT_SHA_LENGTH),
				lot: params.place.lot,
			},
		}),
	]
}

/** Why the worktree's head is not the one approved: it holds commits the lot has not landed (pushed) yet. */
function worktreeReasons(params: { place: LotPlace; landed: string }): string[] {
	const { place, landed } = params
	const head = readGit({ root: place.worktree, args: ['rev-parse', 'HEAD'] }).trim()
	if (head === landed) return []
	return [
		fillMessage({
			template: LOT_APPROVE_LINES.worktreeElsewhere,
			values: {
				head: head.slice(0, SHORT_SHA_LENGTH),
				landed: landed.slice(0, SHORT_SHA_LENGTH),
				lot: place.lot,
			},
		}),
	]
}

/**
 * Why the checks do not let the approval through: they ran on another head than the landed one (a push between the
 * two reads), one failed, one still runs, the head has none, or the `ci-ok` job is not among the green ones (the suite's
 * evidence, read through `ciOkGreenOf`).
 */
function checksReasons(params: {
	changeRequest: ChangeRequest
	checks: ChangeRequestChecks
	landed: string
}): string[] {
	const { checks, landed } = params
	// a change request at another head is named once, by headReasons
	if (params.changeRequest.head === landed && checks.head !== landed)
		return [
			fillMessage({
				template: LOT_APPROVE_LINES.checksElsewhere,
				values: {
					checked: checks.head.slice(0, SHORT_SHA_LENGTH),
					landed: landed.slice(0, SHORT_SHA_LENGTH),
				},
			}),
		]
	if (checks.state === 'green')
		return ciOkGreenOf({ checks: checks.checks })
			? []
			: [
					fillMessage({
						template: LOT_APPROVE_LINES.checksNoCiOk,
						values: {
							job: REQUIRED_CHECK_JOB,
							names: checks.checks.map((check) => check.name).join(', '),
						},
					}),
				]
	if (checks.state === 'none') return [LOT_APPROVE_LINES.checksNone]
	const failing =
		checks.failing.length === 0
			? []
			: [
					fillMessage({
						template: LOT_APPROVE_LINES.checksFailing,
						values: { names: checks.failing.join(', ') },
					}),
				]
	const pending =
		checks.state === 'pending'
			? [
					fillMessage({
						template: LOT_APPROVE_LINES.checksPending,
						values: { names: checks.pending.join(', ') },
					}),
				]
			: []
	return [...failing, ...pending]
}

/** A failing test on the lot's tests record, or a record that does not read, as one reason (D6); none otherwise. */
function testEvidenceReasons(params: { place: LotPlace }): string[] {
	const { lotFolder, worktree } = params.place
	const reason = testEvidenceRefusalOf({ lotFolder, worktree })
	return reason === undefined
		? []
		: [fillMessage({ template: LOT_APPROVE_LINES.failingTests, values: { reason } })]
}

/**
 * The walk that still asks for a step station or holds an open run, as one reason (NXT-1 D4): read with the lot's state
 * set aside, so a `ready` lot's unfinished walk is named too; none otherwise.
 */
function stationOrderReasons(params: { place: LotPlace }): string[] {
	const reason = stationOrderEvidenceRefusalOf({
		lotFolder: params.place.lotFolder,
		stateAside: true,
	})
	return reason === undefined ? [] : [reason]
}

/** The findings other than nits still open, each with its severity, as one reason. */
function blockingReasons(params: { folder: string }): string[] {
	const rows = openBlockingFindings(params)
	if (rows.length === 0) return []
	return [
		fillMessage({
			template: LOT_APPROVE_LINES.blocking,
			values: { rows: rows.map((row) => `${row.id} ${row.severity}`).join(', ') },
		}),
	]
}
