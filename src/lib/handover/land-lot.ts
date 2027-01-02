/**
 * A lot lands through its change request (33CI CI3). The worktree is on the lot's branch; origin is fetched (a failure
 * stops the landing). A push carries only commits, so a worktree holding a change not committed is refused first, before any
 * other check or write, naming the paths. A lot already merged (its change request merged, or its tip or its work in the base: the landing state) is committed: its
 * landed fact written, nothing pushed, the close line printed. Otherwise the lot is rebased onto origin's base branch when behind, or, for a lot that holds a merge, origin's base merged into it (a conflict undone and named; the commits the move wrote held again, a refusal undoing the move), pushed
 * with a lease pinned to the head its last landing pushed (a branch it never pushed must not exist on origin), its open
 * change request reused or a new one opened (its title and body rendered from the lot's records, `lot describe`'s template; a reused one edited when it
 * reads otherwise), always a draft and never queued (`lot approve`, a person's step, queues it; a push that moves a
 * reused change request's head takes it back out of the queue as a draft) - and the landing recorded: `landing.json` in the lot's folder, and
 * the lot's hand-over entry (state pending; committed once its change request merged) that `lot status`, `plan next` and
 * `lot close` read.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { prepareChangeRequest } from '../change-request/change-request-sources.ts'
import { FRAGMENT_PATTERN } from '../change-request/change-request.constants.ts'
import { readSentBody, recordSent, sendWithRecord } from '../change-request/send-with-record.ts'
import { renderChangeRequest } from '../change-request/sent-body.ts'
import { firstLineOf } from '../coordination/bounded-git.ts'
import { recordForecastRun } from '../coordination/forecast-record.ts'
import { forecastConflictsText, forecastHoldText } from '../coordination/forecast-view.ts'
import { AGAINST_MAIN, FORECAST_STEP_LIMIT_MS } from '../coordination/forecast.constants.ts'
import { forecastLot } from '../coordination/forecast.ts'
import { mergeConflictsOf } from '../coordination/merge-forecast.ts'
import { recordBaseDeclared } from '../design/base-declared.ts'
import { designGateOf } from '../design/design-gate.ts'
import { SHORT_SHA_LENGTH } from '../gate-records/gate-records.constants.ts'
import { ORIGIN_BRANCH_REF_PREFIX } from '../gate/gate-base.constants.ts'
import { fetchOrigin, isAncestorCommit, listLotChangePaths, readGit, tryReadGit } from '../git.ts'
import { hostNounsOf } from '../host/select-host.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { LANDED_SCHEMA } from '../landing/landed-record.constants.ts'
import { writeLanded } from '../landing/landed-record.ts'
import { readLandingState } from '../landing/landing-state.ts'
import { workSinceLanding, workSinceLandingText } from '../landing/lost-work.ts'
import { lotBaseOf } from '../landing/lot-base.ts'
import { landedLineOf } from '../landing/lot-landing.ts'
import { lotShapeOf } from '../landing/lot-shape.ts'
import { MERGE_ROLES } from '../landing/merge-into.constants.ts'
import { mergeInto } from '../landing/merge-into.ts'
import { readOwnCommits } from '../landing/own-commits.ts'
import { readStackParent } from '../landing/read-stack-parent.ts'
import { rebaseOnto } from '../landing/rebase-onto.ts'
import { workTreeTopOf } from '../review-rounds/worktree-state.ts'
import { COMMIT_FAULT_LANDING_LINE } from '../rules/commit-messages.constants.ts'
import { lotCommitFaults, readLotCommits } from '../rules/commit-messages.ts'
import { readIdentity } from '../store/identity.ts'
import { keepNextOf, keptByDecision } from '../store/lot-keep.ts'
import { replaceWhole } from '../store/publish.ts'
import { REOPEN_LAND_LINES } from '../store/reopen-lot.constants.ts'
import { readyMarkOf } from '../store/reopen-lot.ts'
import { openReopenOf } from '../store/reopen-state.ts'
import { RUN_LOCK_LINES } from '../store/run-lock.constants.ts'
import { holdsRunLock, takeRunLock } from '../store/run-lock.ts'
import { scopeGuardOf, scopeRefusalLinesOf } from '../store/scope-guard.ts'
import { readStack, readStackRecord } from '../store/stack.ts'
import { stationOrderEvidenceRefusalOf } from '../store/station-order-evidence.ts'
import { STATION_ORDER_EVIDENCE } from '../store/station-order.constants.ts'
import { STORE_FILES, STORE_REFUSAL } from '../store/store.constants.ts'
import { appendTransitionIfAny, readTransitions } from '../store/transitions.ts'
import { testEvidenceRefusalOf } from '../tdd/test-evidence.ts'
import { packagePathsOf } from '../worktree/lot-files.ts'
import { commitFirstRefusal } from '../worktree/uncommitted.ts'
import { registeredEntryOf } from './handover-store-read.ts'
import { findHandoverStore, recordHandoverState, registerHandover } from './handover-store.ts'
import { HANDOVER_LOT_REFUSALS } from './handover.constants.ts'
import {
	LANDING_FILE,
	LANDING_LINES,
	LANDING_SCHEMA,
	NOT_UNDONE_EXIT_CODE,
	ORIGIN_LABEL,
	PUSH_REJECTED_PATTERN,
	PUSHED_OUTSIDE_PATTERN,
} from './land-lot.constants.ts'
import { NOTHING_BEYOND_BASE_LINE } from './land-push.constants.ts'
import { readLanding, readRawLanding } from './land-record.ts'
import { prepareStackLanding, settleStackedChangeRequest } from './land-stack.ts'
import {
	changesNameFault,
	commitNameFault,
	landingNamesOf,
	nameRefusalOf,
	textNameRefusalOf,
} from './landing-names.ts'

import type {
	ChangeRequestText,
	PreparedChangeRequest,
} from '../change-request/change-request.types.ts'
import type { HostAdapter, HostRefusal, ChangeRequest } from '../host/host.types.ts'
import type { LandedFact } from '../landing/landed-record.types.ts'
import type { LandingBase } from '../landing/lot-base.types.ts'
import type { LotCommit, LotCommitsRange } from '../rules/commit-messages.types.ts'
import type { KeepDecision } from '../store/keep-decisions.types.ts'
import type {
	LandingRecord,
	LandingResult,
	LandLotHeldParams,
	LandLotParams,
	OriginMove,
} from './land-lot.types.ts'
import type { StackLanding } from './land-stack.types.ts'
import type { LandingChangeEntry } from './landing-names.types.ts'

/**
 * Lands the lot on `branch` checked out in `worktree` into `base` through `host` as a draft, never queued (CI runs on
 * every push while the lot goes on; `lot approve` queues it). Never throws for a refusal: its line, exit 1.
 *
 * @intent land a lot through its change request and the queue
 * @internal
 */
export function landLot(params: LandLotParams): LandingResult {
	// the lot's run lock is held from the start to the end of the landing, host calls included: no run starts under it
	const lock = takeRunLock({ lockFolder: params.lotFolder, name: params.lot })
	if ('refused' in lock) return { exitCode: 1, lines: [lock.refused] }
	try {
		return landLotHeld({ ...params, lock })
	} finally {
		lock.release()
	}
}

/**
 * The landing of `landLot`, under the run lock its caller holds (`lot land` takes it before it reads anything).
 *
 * @intent land a lot under a run lock already held
 * @internal
 */
export function landLotHeld(params: LandLotHeldParams): LandingResult {
	if (
		params.lock.lockFolder !== params.lotFolder ||
		!holdsRunLock({ lockFolder: params.lotFolder })
	)
		throw new Error(fillMessage({ template: RUN_LOCK_LINES.notHeld, values: { name: params.lot } }))
	// read first, once: the head every hold judges, every move starts from and the push sends (LND-1)
	const entryHead = tryReadGit({ root: params.worktree, args: ['rev-parse', 'HEAD'] })?.trim() ?? ''
	const entered = enteredLanding(params)
	if ('exitCode' in entered) return entered
	const { worktree, branch } = params
	const first = headMovedRefusal({ worktree, branch, expected: entryHead, kind: 'before' })
	if (first !== undefined) return first
	const stacked = stackMoved({ ...params, landing: entered.landing, entryHead })
	if ('exitCode' in stacked) return stacked
	const { stack } = stacked
	const second = headMovedRefusal({ worktree, branch, expected: stacked.head, kind: 'after' })
	if (second !== undefined) return second
	const registered = registeredLanding({ ...params, stack, head: stacked.head })
	if ('exitCode' in registered) return registered
	const third = headMovedRefusal({ worktree, branch, expected: stacked.head, kind: 'after' })
	if (third !== undefined) return third
	const moved = originMoved({
		...params,
		stack,
		entryHead,
		head: stacked.head,
		lines: [...(stack?.lines ?? []), ...registered.lines],
	})
	if ('exitCode' in moved) return moved
	const { lines } = moved
	const judgedHead = moved.head
	const fourth = headMovedRefusal({ worktree, branch, expected: judgedHead, kind: 'after' })
	if (fourth !== undefined) return fourth
	// the scope once more, on the moved head, against what the change request merges into
	const outside = movedScopeRefusalOf({ ...params, stack })
	if (outside !== undefined)
		return judgedHead === entryHead
			? { exitCode: 1, lines: [...lines, ...outside] }
			: undoMoves({ ...params, entryHead, movedHead: judgedHead, lines: [...lines, ...outside] })
	const held = heldText({ ...params, stack, known: entered.known, lines })
	if ('exitCode' in held) return held
	const last = headMovedRefusal({ worktree, branch, expected: judgedHead, kind: 'after' })
	if (last !== undefined) return last
	const pushed = dequeueAndPush({
		...params,
		changeRequest: entered.known,
		lease: stack?.lease,
		lines,
		judgedHead,
	})
	if ('exitCode' in pushed) return pushed
	return publishLanding({
		...params,
		known: entered.known,
		...held.rendered,
		head: pushed.head,
		entry: registered.entry,
		lines: pushed.lines,
		stack,
	})
}

/**
 * The refusal of a landing whose branch is no longer at the head it judged (a commit made while it ran): `before` any
 * move nothing was moved, `after` one the landing's own moves stay; the commit stays either way (never reset, never
 * pushed unjudged); undefined while the branch is still at `expected`.
 */
function headMovedRefusal(params: {
	worktree: string
	branch: string
	expected: string
	kind: 'before' | 'after'
}): LandingResult | undefined {
	const head = tryReadGit({ root: params.worktree, args: ['rev-parse', 'HEAD'] })?.trim() ?? ''
	if (head === params.expected) return undefined
	const template = params.kind === 'before' ? LANDING_LINES.headMoved : LANDING_LINES.headMovedAfter
	return refused(
		fillMessage({
			template,
			values: {
				branch: params.branch,
				expected: params.expected.slice(0, SHORT_SHA_LENGTH),
				head: head.slice(0, SHORT_SHA_LENGTH),
			},
		}),
	)
}

/**
 * `range` (a move's commits: `<onto>..HEAD` or `HEAD^!`) read against `head`, the head the move left: a commit made after
 * the move is not in the range the holds judge.
 */
function rangeAtHead(params: { range: string; head: string }): string {
	return params.range.replace(
		/(^|\.\.)HEAD(?=\^!$|$)/,
		(_match, lead: string) => `${lead}${params.head}`,
	)
}

/**
 * The landing's entry checks, before anything is written: the lot committed and ready, its change request read, a
 * lot already merged answered as landed, a local hand-over's committed entry, then the holds on its committed work
 * and its tests on record. The landing record and the known change request, or the answer that ends the landing.
 */
function enteredLanding(
	params: LandLotParams,
): LandingResult | { landing: LandingRecord | undefined; known: ChangeRequest | undefined } {
	const { worktree, branch, base, host } = params
	// first: no later check reads a tree that is not HEAD, and nothing is written for one that is not committed
	const uncommitted = commitFirstRefusal({ verb: 'land', lot: params.lot, worktree })
	if (uncommitted !== undefined) return refused(uncommitted)
	const unready = unreadyRefusal({ worktree, branch, base, lotFolder: params.lotFolder })
	if (unready !== undefined) return refused(unready)
	const landing = readLanding({ lotFolder: params.lotFolder })
	const known = readKnownChangeRequest({ worktree, branch, landing, host })
	if ('refusal' in known)
		return refused(LANDING_LINES.hostRefused.replace('{reason}', () => known.refusal))
	// a lot already merged is committed: its change request merged, or its tip or work in the base (git alone)
	const merged = mergedFactOf({ ...params, changeRequest: known.changeRequest })
	if (merged !== undefined) return landedLot({ ...params, fact: merged })
	// read, never written, before any refusal: a lot committed by a local hand-over gets the registry's committed answer
	const committed = committedEntryRefusal({ worktree, lotFolder: params.lotFolder })
	if (committed !== undefined) return refused(committed)
	// the lot's committed work held to its scope, then its commits' identities, before anything is written: no entry,
	// no rebase, no push (SAFE 3.4, LEH-SKW A6)
	const held = landingHoldRefusalOf({ lotFolder: params.lotFolder, worktree, base })
	if (held !== undefined) return { exitCode: 1, lines: held }
	// a failing test on record holds the committed head before anything is written: no entry, no rebase, no push (D5)
	const testsRefusal = testEvidenceRefusalOf({ lotFolder: params.lotFolder, worktree })
	if (testsRefusal !== undefined)
		return refused(LANDING_LINES.failingTests.replace('{reason}', () => testsRefusal))
	// a walk that still asks for a step station, or holds an open run, holds the landing the same way (NXT-1 D4)
	const orderRefusal = stationOrderEvidenceRefusalOf({ lotFolder: params.lotFolder })
	if (orderRefusal !== undefined)
		return refused(
			fillMessage({ template: STATION_ORDER_EVIDENCE.land, values: { reason: orderRefusal } }),
		)
	return { landing, known: known.changeRequest }
}

/**
 * A lot started on another lands on it (33CI CI4): moved onto its parent, or off it once the parent merged; the
 * commits that move wrote held again before the forecast and the entry, a refusal undoing every move. The stack's
 * answer (undefined for a lot that is not stacked), or the answer that ends the landing.
 */
function stackMoved(
	params: LandLotParams & { landing: LandingRecord | undefined; entryHead: string },
): LandingResult | { stack: StackLanding | undefined; head: string } {
	const stack = prepareStackLanding(params)
	if (stack === undefined) return { stack, head: params.entryHead }
	if ('refusal' in stack) return { exitCode: stack.exitCode, lines: [stack.refusal] }
	// a move that wrote returns the head it left, read at once, before the hold; a no-op returns the head it was given
	const head =
		stack.wrote === undefined && stack.lease === undefined
			? params.entryHead
			: readGit({ root: params.worktree, args: ['rev-parse', 'HEAD'] }).trim()
	const held =
		stack.wrote === undefined
			? undefined
			: movedCommitsRefusalOf({ ...params, range: rangeAtHead({ range: stack.wrote, head }) })
	if (held !== undefined)
		return undoMoves({ ...params, movedHead: head, lines: [...stack.lines, ...held] })
	return { stack, head }
}

/**
 * Before the move onto origin: a branch the base already holds refused, the forecast against origin's base (none on
 * an open parent), then the lot's registry entry. The entry and the forecast's lines, or the refusal.
 */
function registeredLanding(
	params: LandLotParams & { stack: StackLanding | undefined; head: string },
): LandingResult | { entry: string; lines: string[] } {
	// a branch the base already holds has nothing to land: refused before any entry, push or change request
	const empty = nothingBeyondBase(params)
	if (empty !== undefined) return refused(empty)
	const forecast = landingForecast({
		...params,
		onOpenParent: params.stack !== undefined && !params.stack.parentMerged,
	})
	if ('refusal' in forecast) return refused(forecast.refusal)
	const registered = registerLotEntry(params)
	if ('refusal' in registered) return refused(registered.refusal)
	return { entry: registered.entry, lines: forecast.lines }
}

/**
 * The move onto origin's base (`ontoOrigin`), never for a lot on an open parent (it carries the parent's commits);
 * the commits it wrote held again, a refusal undoing every move of this landing. The lines so far with its own, or
 * the answer that ends the landing.
 */
function originMoved(params: {
	lotFolder: string
	worktree: string
	branch: string
	base: string
	stack: StackLanding | undefined
	entryHead: string
	/** The head the landing judged so far: what a move that did nothing returns. */
	head: string
	lines: string[]
}): LandingResult | { lines: string[]; head: string } {
	const { stack } = params
	const moved: OriginMove = stack !== undefined && !stack.parentMerged ? {} : ontoOrigin(params)
	if ('refusal' in moved) return { exitCode: moved.exitCode, lines: [moved.refusal] }
	const lines = moved.line ? [...params.lines, moved.line] : params.lines
	if (moved.wrote === undefined) return { lines, head: params.head }
	// read once right after the move's own git command, before the hold judges `<onto>..<that head>`
	const head = readGit({ root: params.worktree, args: ['rev-parse', 'HEAD'] }).trim()
	const held = movedCommitsRefusalOf({
		...params,
		range: rangeAtHead({ range: moved.wrote, head }),
	})
	if (held !== undefined)
		return undoMoves({ ...params, movedHead: head, lines: [...lines, ...held] })
	return { lines, head }
}

/**
 * On the base the lot now sits on: a store lot's design held (DG2), its change request text rendered against origin's
 * base, then that title and body held to the model names, before any push. The rendered text, or the refusal after
 * `lines`.
 */
function heldText(
	params: LandLotParams & {
		stack: StackLanding | undefined
		known: ChangeRequest | undefined
		lines: string[]
	},
): LandingResult | { rendered: { text: ChangeRequestText; prepared: PreparedChangeRequest } } {
	const { worktree, base, lines } = params
	const baseRef = params.stack?.textBase ?? `${ORIGIN_BRANCH_REF_PREFIX}${base}`
	const designRefusal = landingDesignRefusalOf({
		lotFolder: params.lotFolder,
		worktree,
		base,
		baseRef,
	})
	if (designRefusal !== undefined) return { exitCode: 1, lines: [...lines, designRefusal] }
	// rendered on the moved head against origin's base (a lot base sees the base's line too); unrendered pushes nothing
	const rendered = renderedText({ ...params, baseRef: `${ORIGIN_BRANCH_REF_PREFIX}${base}` })
	if ('refusal' in rendered)
		return {
			exitCode: 1,
			lines: [...lines, LANDING_LINES.unrendered.replace('{reason}', () => rendered.refusal)],
		}
	const named = textNameRefusalOf({
		lotFolder: params.lotFolder,
		template: rendered.prepared.template,
		text: rendered.text,
		nouns: rendered.prepared.nouns,
	})
	if (named !== undefined)
		return {
			exitCode: 1,
			lines: [...lines, LANDING_LINES.unrendered.replace('{reason}', () => named)],
		}
	return { rendered }
}

/**
 * The landing recorded, then the ready mark of a land after a reopen (RW-1 design 3.1), only when the lot
 * reads reopened; the refusal line when it cannot be written (`lot land` again records it).
 */
function recordLanding(params: {
	lot: string
	lotFolder: string
	branch: string
	changeRequest: ChangeRequest
	head: string
	now: Date
}): string | undefined {
	writeLanding({
		lotFolder: params.lotFolder,
		changeRequest: params.changeRequest,
		branch: params.branch,
		head: params.head,
		now: params.now,
	})
	// decided once, before any write: a lot never reopened lands exactly as it did
	if (!isReopened({ lotFolder: params.lotFolder })) return undefined
	try {
		appendTransitionIfAny({
			lotFolder: params.lotFolder,
			next: function readyMarkIfReopened({ last }) {
				if (last === undefined) return undefined
				return readyMarkOf({
					transitions: readTransitions({ lotFolder: params.lotFolder }),
					head: params.head,
					at: params.now.toISOString(),
				})
			},
		})
		return undefined
	} catch {
		return fillMessage({
			template: REOPEN_LAND_LINES.readyUnrecorded,
			values: { lot: params.lot, head: params.head.slice(0, SHORT_SHA_LENGTH) },
		})
	}
}

/** Whether the lot reads reopened; a transitions read that fails reads not reopened (the land goes on as before). */
function isReopened(params: { lotFolder: string }): boolean {
	try {
		return (
			openReopenOf({ transitions: readTransitions({ lotFolder: params.lotFolder }) }) !== undefined
		)
	} catch {
		return false
	}
}

/**
 * The push of a landing: a reused change request whose head to push no person approved taken out of the queue first (an
 * approval is for one head: no refusal after the push leaves an unapproved head queued), then the committed head
 * pushed with its lease and recorded; the head pushed and the lines so far with what it said, or the refusal.
 */
function dequeueAndPush(params: {
	worktree: string
	branch: string
	base: string
	lotFolder: string
	host: HostAdapter
	changeRequest: ChangeRequest | undefined
	/** The head the host rewrote origin's branch to (a native stack whose parent merged): the push's lease. */
	lease: string | undefined
	lines: readonly string[]
	/** The head the landing judged: what is dequeued for, pushed and recorded. */
	judgedHead: string
}): { head: string; lines: string[] } | LandingResult {
	const { worktree, branch, base, host } = params
	const head = params.judgedHead
	// an approval is for one head: out of the queue before the push, so no refusal after it leaves a head unapproved
	const dequeued = dequeueUnapproved({
		host,
		worktree,
		lotFolder: params.lotFolder,
		changeRequest: params.changeRequest,
		head,
	})
	if (dequeued !== undefined && 'refusal' in dequeued)
		return {
			exitCode: 1,
			lines: [
				...params.lines,
				LANDING_LINES.hostRefused.replace('{reason}', () => dequeued.refusal),
			],
		}
	const lines = dequeued === undefined ? [...params.lines] : [...params.lines, dequeued.line]
	// the host rewrote origin's branch (a native stack whose parent merged): that head is the lease
	if (params.lease !== undefined)
		recordPushedHead({ lotFolder: params.lotFolder, branch, head: params.lease })
	const expected = leaseOf({ worktree, branch, base, lotFolder: params.lotFolder })
	const pushProblem = pushLot({ worktree, branch, expected, head })
	if (pushProblem !== undefined)
		return {
			exitCode: 1,
			lines: [
				...lines,
				expected === '' && PUSHED_OUTSIDE_PATTERN.test(pushProblem)
					? LANDING_LINES.pushedOutside.replace('{branch}', () => branch)
					: LANDING_LINES.pushRefused
							.replace('{branch}', () => branch)
							.replace('{reason}', () => pushProblem),
			],
		}
	// kept at once: a host that refuses to open the change request must not make the next landing's push "outside"
	recordPushedHead({ lotFolder: params.lotFolder, branch, head })
	return {
		head,
		lines: [
			...lines,
			LANDING_LINES.pushed
				.replace('{branch}', () => branch)
				.replace('{commit}', head.slice(0, SHORT_SHA_LENGTH)),
		],
	}
}

/**
 * A reused change request queued or ready whose head to push no person approved (`approvals.jsonl`): taken back out of
 * the queue as a draft, before the push, its line; the host's refusal; undefined when nothing is to take back (no
 * change request, a draft not queued, or the head a person approved: that approval stands). Every landing checks, so a
 * landing stopped after its push heals on the next one.
 */
function dequeueUnapproved(params: {
	host: HostAdapter
	worktree: string
	lotFolder: string
	changeRequest: ChangeRequest | undefined
	head: string
}): { line: string } | HostRefusal | undefined {
	const { changeRequest } = params
	// a draft never joins the queue: auto-merge alone can queue it
	if (changeRequest === undefined || (changeRequest.draft && !changeRequest.queued))
		return undefined
	if (
		approvedHeadsOf({ lotFolder: params.lotFolder, number: changeRequest.number }).has(params.head)
	)
		return undefined
	// a ready one may sit in the queue without auto-merge (a stack merge): asked only when auto-merge is off
	const queued = changeRequest.queued
		? { queued: true }
		: params.host.readQueued({ root: params.worktree, number: changeRequest.number })
	if ('refusal' in queued) return queued
	const drafted = params.host.draftChangeRequest({
		root: params.worktree,
		number: changeRequest.number,
		queued: queued.queued,
		draft: changeRequest.draft,
	})
	return (
		drafted ?? {
			line: fillMessage({
				template: LANDING_LINES.drafted,
				values: { ...hostNounsOf({ root: params.worktree }), number: String(changeRequest.number) },
			}),
		}
	)
}

/** The heads a person approved for change request `number`, from the lot folder's `approvals.jsonl`; none when absent. */
function approvedHeadsOf(params: { lotFolder: string; number: number }): Set<string> {
	const file = join(params.lotFolder, STORE_FILES.approvals)
	if (!existsSync(file)) return new Set()
	const heads = readFileSync(file, 'utf8')
		.split('\n')
		.flatMap(function approvedHead(line) {
			try {
				const parsed = JSON.parse(line) as { head?: unknown; number?: unknown }
				return parsed.number === params.number && typeof parsed.head === 'string'
					? [parsed.head]
					: []
			} catch {
				return []
			}
		})
	return new Set(heads)
}

/**
 * The forecast of a landing (33CO 4.2): the committed head against the base just fetched, before any entry, rebase or
 * push (a lot on an open parent is not rebased onto the base, so not compared with it), then the pairs with the other
 * open lots, recorded and printed for information.
 */
function landingForecast(params: {
	worktree: string
	base: string
	head: string
	lotFolder: string
	now: Date
	onOpenParent: boolean
}): { lines: string[] } | { refusal: string } {
	const refusal = params.onOpenParent ? undefined : baseConflictRefusal(params)
	if (refusal !== undefined) return { refusal }
	return { lines: landPairLines(params) }
}

/**
 * Why the lot's committed head cannot land on `origin/<base>`: their merge conflicts (files and ranges) or cannot be
 * forecast (fails closed); undefined when it merges clean. Writes no worktree, index or ref.
 */
function baseConflictRefusal(params: {
	worktree: string
	base: string
	head: string
}): string | undefined {
	const { worktree, base } = params
	const originTip = tryReadGit({
		root: worktree,
		args: ['rev-parse', '--verify', '--quiet', `${ORIGIN_BRANCH_REF_PREFIX}${base}^{commit}`],
	})?.trim()
	const { head } = params
	if (!originTip || !head)
		return fillMessage({
			template: LANDING_LINES.forecastUnknown,
			values: { base, reason: `${ORIGIN_BRANCH_REF_PREFIX}${base} or HEAD does not resolve` },
		})
	const merged = mergeConflictsOf({
		root: worktree,
		ours: originTip,
		theirs: head,
		lot: base,
		limitMs: FORECAST_STEP_LIMIT_MS,
	})
	if ('reason' in merged)
		return fillMessage({
			template: LANDING_LINES.forecastUnknown,
			values: { base, reason: merged.reason },
		})
	if (merged.conflicts.length === 0) return undefined
	const shape = lotShapeOf({ worktree, upstream: originTip })
	if (typeof shape === 'object')
		return LANDING_LINES.shapeUnread
			.replace('{upstream}', () => `${ORIGIN_BRANCH_REF_PREFIX}${base}`)
			.replace('{reason}', () => shape.reason)
	return fillMessage({
		template:
			shape === 'merge' ? LANDING_LINES.baseConflictMerged : LANDING_LINES.baseConflictLinear,
		values: { base, conflicts: forecastConflictsText({ conflicts: merged.conflicts }) },
	})
}

/**
 * The lot's forecast against every other open lot (trigger `land`), recorded, and one line per pair it does not clear,
 * for information only: the first to land wins, the other lot's next forecast shows it against main.
 */
function landPairLines(params: { lotFolder: string; now: Date }): string[] {
	const { now } = params
	const run = forecastLot({ lotFolder: params.lotFolder, trigger: 'land', now: () => now })
	if ('refusal' in run) return []
	const recorded = recordForecastRun({ lotFolder: params.lotFolder, run, trigger: 'land' })
	const held = run.lines.flatMap((line) => {
		const hold = line.against === AGAINST_MAIN ? undefined : forecastHoldText(line)
		return hold === undefined
			? []
			: [fillMessage({ template: LANDING_LINES.pairHeld, values: { lot: line.against, hold } })]
	})
	return [...held, ...recorded.notes]
}

/** The first of `branches` whose copy of origin's branch is a symbolic ref. */
function symbolicCopyOf(params: { worktree: string; branches: string[] }): string | undefined {
	return params.branches.find(function isSymbolic(branch) {
		const ref = `${ORIGIN_BRANCH_REF_PREFIX}${branch}`
		return (
			tryReadGit({ root: params.worktree, args: ['symbolic-ref', '--quiet', ref] }) !== undefined
		)
	})
}

/** The branch of the lot a stacked lot was started on, as that lot's record names it; none when not stacked. */
function parentBranchesOf(params: { lotFolder: string }): string[] {
	const record = readStackRecord({ lotFolder: params.lotFolder })
	if (record === undefined) return []
	const parent = readIdentity({ lotFolder: join(dirname(params.lotFolder), record.parent) })
	return parent === undefined ? [] : [parent.branch]
}

/**
 * Why origin cannot be landed on: its fetch failed, a copy of a branch the holds read is a symbolic ref (a fetch
 * leaves it where it points), or origin holds no base branch; undefined once fetched.
 */
function fetchRefusal(params: {
	worktree: string
	base: string
	lotFolder: string
}): string | undefined {
	const fetchProblem = fetchOrigin({ root: params.worktree })
	if (fetchProblem !== undefined)
		return LANDING_LINES.fetchFailed.replace('{reason}', () => fetchProblem)
	const symbolic = symbolicCopyOf({
		worktree: params.worktree,
		branches: [params.base, ...parentBranchesOf({ lotFolder: params.lotFolder })],
	})
	if (symbolic !== undefined)
		return LANDING_LINES.symbolicRef.replaceAll('{branch}', () => symbolic)
	const baseRef = tryReadGit({
		root: params.worktree,
		args: ['rev-parse', '--verify', '--quiet', `${ORIGIN_BRANCH_REF_PREFIX}${params.base}`],
	})
	return baseRef === undefined
		? LANDING_LINES.noBase.replace('{base}', () => params.base)
		: undefined
}

/**
 * Why the lot cannot land yet, before anything is asked of the host or pushed: its worktree is not on its branch,
 * origin cannot be fetched or holds no base branch, or its records do not render a public change request text
 * (`prepareChangeRequest`, the template of its head or of the base).
 */
function unreadyRefusal(params: {
	worktree: string
	branch: string
	base: string
	lotFolder: string
}): string | undefined {
	const { worktree, branch } = params
	const current = tryReadGit({ root: worktree, args: ['symbolic-ref', '--quiet', 'HEAD'] })?.trim()
	if (current !== `refs/heads/${branch}`)
		return LANDING_LINES.notOnBranch
			.replace('{worktree}', () => worktree)
			.replace('{branch}', () => branch)
			.replace('{head}', () => current ?? 'detached')
	const fetched = fetchRefusal({ worktree, base: params.base, lotFolder: params.lotFolder })
	if (fetched !== undefined) return fetched
	// the lot's head, else the base's: a lot cut before the template changed takes it at its rebase, checked then
	const baseRef = `${ORIGIN_BRANCH_REF_PREFIX}${params.base}`
	const checked = prepareChangeRequest({
		lotFolder: params.lotFolder,
		worktree,
		baseRef,
		templateRefs: ['HEAD', baseRef],
	})
	return 'refusal' in checked
		? LANDING_LINES.unrendered.replace('{reason}', () => checked.refusal)
		: undefined
}

/**
 * After the push: the lot's change request, its text rendered on the pushed head (`lot describe`'s template), reused or opened
 * with it, the landing recorded at once (the next push's lease needs its head, whatever the host
 * answers next), a reused one edited when its title or body reads otherwise; never queued. `lines` holds
 * what the landing said so far.
 */
function publishLanding(params: {
	lot: string
	worktree: string
	branch: string
	base: string
	lotFolder: string
	host: HostAdapter
	now: Date
	known: ChangeRequest | undefined
	/** The lot's text, rendered on the head just pushed, and what it was rendered from: the send renders it again. */
	text: ChangeRequestText
	prepared: PreparedChangeRequest
	head: string
	entry: string
	lines: string[]
	/** The stack step's answer: the base the change request merges into, how it queues. */
	stack: StackLanding | undefined
	keep?: KeepDecision
}): LandingResult {
	const { worktree, host, known, text, stack } = params
	const lines = [...params.lines]
	const changeRequest =
		known ?? openLot({ ...params, base: stack?.changeRequestBase ?? params.base, text })
	if ('refusal' in changeRequest)
		return {
			exitCode: 1,
			lines: [
				...lines,
				fillMessage({
					template: LANDING_LINES.openRefusedAfterPush,
					values: {
						...hostNounsOf({ root: worktree }),
						reason: changeRequest.refusal,
						head: params.head.slice(0, SHORT_SHA_LENGTH),
						lot: params.lot,
					},
				}),
			],
		}
	lines.push(openedLineOf({ known: known !== undefined, changeRequest, worktree: params.worktree }))
	const unrecorded = recordLanding({ ...params, changeRequest })
	if (unrecorded !== undefined) return { exitCode: 1, lines: [...lines, unrecorded] }
	const edited = sentAfterPush({ ...params, changeRequest })
	if ('refusal' in edited) return { exitCode: 1, lines: [...lines, edited.refusal] }
	if (edited.line !== undefined) lines.push(edited.line)
	if (stack !== undefined) {
		const settled = settleStackedChangeRequest({
			worktree,
			host,
			stack,
			changeRequest: changeRequest,
			opened: known === undefined,
		})
		if ('refusal' in settled)
			return {
				exitCode: 1,
				lines: [...lines, LANDING_LINES.hostRefused.replace('{reason}', () => settled.refusal)],
			}
		lines.push(...settled.lines)
	}
	const kept = keptByDecision({ keep: params.keep })
	lines.push(
		kept === undefined
			? LANDING_LINES.closeWhenMerged
					.replace('{entry}', () => params.entry)
					.replace('{lot}', () => params.lot)
			: fillMessage({
					template: LANDING_LINES.closeWhenMergedKept,
					values: { lot: params.lot, kept },
				}),
		LANDING_LINES.draft.replace('{lot}', () => params.lot),
	)
	return { exitCode: 0, lines }
}

/**
 * The registry's committed answer for the lot's folder, read without writing (`registerHandover` refuses a committed
 * entry the same way, after a write would be decided); undefined when the folder has no committed entry.
 */
function committedEntryRefusal(params: {
	worktree: string
	lotFolder: string
}): string | undefined {
	const store = findHandoverStore(params.worktree)
	const registered =
		store === undefined ? undefined : registeredEntryOf({ store, folder: params.lotFolder })
	if (registered?.state !== 'committed') return undefined
	return LANDING_LINES.registryRefused.replace('{reason}', () =>
		HANDOVER_LOT_REFUSALS.committed.replace('{entry}', () => registered.name),
	)
}

/** The lot's hand-over entry registered (its name), or the store's refusal as the landing's line. */
function registerLotEntry(params: {
	worktree: string
	lotFolder: string
	branch: string
	now: Date
}): { entry: string } | { refusal: string } {
	try {
		return {
			entry: registerHandover({
				root: params.worktree,
				folder: params.lotFolder,
				branch: params.branch,
				now: params.now,
			}),
		}
	} catch (error) {
		if ((error as Error).name !== STORE_REFUSAL) throw error
		return {
			refusal: LANDING_LINES.registryRefused.replace('{reason}', () => (error as Error).message),
		}
	}
}

/**
 * The change request the lot lands through, as the host holds it now: the one its landing recorded (by number), else
 * the branch's open one; a closed one is none (a new one is opened).
 */
function readKnownChangeRequest(params: {
	worktree: string
	branch: string
	landing: LandingRecord | undefined
	host: HostAdapter
}): { changeRequest: ChangeRequest | undefined } | { refusal: string } {
	const ref =
		params.landing?.branch === params.branch ? String(params.landing.number) : params.branch
	const read = params.host.readChangeRequest({ root: params.worktree, ref })
	if (read !== undefined && 'refusal' in read) return read
	if (read === undefined || read.state === 'closed') return { changeRequest: undefined }
	// a merged change request of the branch name that this lot never recorded is another lot's: a new one is opened
	if (read.state === 'merged' && ref === params.branch) return { changeRequest: undefined }
	return { changeRequest: read }
}

/**
 * The landed fact of a lot already merged: its change request merged (the host's), else its tip or its work in origin's
 * base (git alone); undefined while it is not merged.
 */
function mergedFactOf(params: {
	worktree: string
	branch: string
	base: string
	lotFolder: string
	changeRequest: ChangeRequest | undefined
	now: Date
}): LandedFact | undefined {
	const { worktree, changeRequest } = params
	const at = params.now.toISOString()
	if (changeRequest?.state === 'merged')
		return {
			schema: LANDED_SCHEMA,
			how: 'host',
			tip: changeRequest.head,
			base: params.base,
			changeRequest: { number: changeRequest.number, url: changeRequest.url },
			at,
		}
	const baseRef = `${ORIGIN_BRANCH_REF_PREFIX}${params.base}`
	const cut = cutOf({ worktree, lotFolder: params.lotFolder, baseRef })
	const state = readLandingState({
		root: worktree,
		branch: params.branch,
		baseRef,
		cut,
		ownCommits: readOwnCommits({ lotFolder: params.lotFolder }) ?? null,
	})
	if (state.kind !== 'merged') return undefined
	return { schema: LANDED_SCHEMA, how: state.how, tip: state.tip, base: params.base, at }
}

/** The commit the lot was cut from: its identity's, else where its HEAD forks from the base ref. */
function cutOf(params: { worktree: string; lotFolder: string; baseRef: string }): string {
	return (
		readIdentity({ lotFolder: params.lotFolder })?.base.commit ??
		tryReadGit({ root: params.worktree, args: ['merge-base', 'HEAD', params.baseRef] })?.trim() ??
		''
	)
}

/**
 * A merged lot committed: its landed fact written, its hand-over entry committed, the line naming how it landed, the
 * work it holds since (it lands in a new lot), and the close line; nothing pushed.
 */
function landedLot(params: {
	lot: string
	worktree: string
	branch: string
	base: string
	lotFolder: string
	fact: LandedFact
	keep?: KeepDecision
}): LandingResult {
	const { fact, worktree } = params
	writeLanded({ lotFolder: params.lotFolder, fact })
	recordHandoverState({
		store: findHandoverStore(worktree),
		folder: params.lotFolder,
		state: 'committed',
	})
	const baseRef = `${ORIGIN_BRANCH_REF_PREFIX}${params.base}`
	const since = workSinceLanding({
		root: worktree,
		branch: params.branch,
		cut: cutOf({ worktree, lotFolder: params.lotFolder, baseRef }),
		landedTip: fact.tip,
		baseRef,
	})
	return {
		exitCode: 0,
		lines: [
			fillMessage({
				template: LANDING_LINES.committed,
				values: { landed: landedLineOf({ fact, nouns: hostNounsOf({ root: params.worktree }) }) },
			}),
			...(since.length === 0
				? []
				: [
						fillMessage({
							template: LANDING_LINES.workSince,
							values: { work: workSinceLandingText(since) },
						}),
					]),
			closeLandedLineOf({ lot: params.lot, keep: params.keep }),
		],
	}
}

/** The last line of a committed lot: its close; for a lot kept on purpose, its keep and how to release it (KEEP 3.8). */
function closeLandedLineOf(params: { lot: string; keep: KeepDecision | undefined }): string {
	const { lot, keep } = params
	const kept = keptByDecision({ keep })
	if (keep === undefined || kept === undefined)
		return fillMessage({ template: LANDING_LINES.closeLanded, values: { lot } })
	return fillMessage({
		template: LANDING_LINES.closeLandedKept,
		values: { kept, next: keepNextOf({ name: lot, keep }) },
	})
}

/**
 * The lot moved onto `origin/<base>` when it does not hold it: a lot that holds a merge (`lotShapeOf`) gets the tip
 * merged in (`mergeInto`), never a rebase that would drop the merge's resolution; a linear lot is rebased. A conflict
 * undoes the move and is a refusal; a shape that cannot be read refuses.
 */
function ontoOrigin(params: { worktree: string; base: string }): OriginMove {
	const { worktree, base } = params
	const originTip = tryReadGit({
		root: worktree,
		args: ['rev-parse', '--verify', '--quiet', `${ORIGIN_BRANCH_REF_PREFIX}${base}`],
	})?.trim()
	if (originTip === undefined) return {}
	if (isAncestorCommit({ root: worktree, ancestor: originTip, descendant: 'HEAD' })) return {}
	const label = ORIGIN_LABEL.replace('{branch}', () => base)
	const shape = lotShapeOf({ worktree, upstream: originTip })
	if (typeof shape === 'object')
		return {
			refusal: LANDING_LINES.shapeUnread
				.replace('{upstream}', () => label)
				.replace('{reason}', () => shape.reason),
			exitCode: 1,
		}
	if (shape === 'merge') return mergeOntoOrigin({ worktree, originTip, label })
	return rebaseOntoOrigin({ worktree, base, originTip })
}

/** Origin's tip merged into a lot that holds a merge, each answer of `mergeInto` in the landing's words. */
function mergeOntoOrigin(params: {
	worktree: string
	originTip: string
	label: string
}): OriginMove {
	const { label } = params
	const merged = mergeInto({
		worktree: params.worktree,
		tip: params.originTip,
		role: MERGE_ROLES.ontoOrigin,
	})
	switch (merged.kind) {
		case 'done':
			return {
				line: LANDING_LINES.merged
					.replace('{label}', () => label)
					.replace('{commit}', params.originTip.slice(0, SHORT_SHA_LENGTH)),
				wrote: 'HEAD^!',
			}
		case 'conflict':
			return {
				refusal: LANDING_LINES.mergeConflict
					.replaceAll('{label}', () => label)
					.replace('{files}', () =>
						merged.files.length > 0 ? merged.files.join(', ') : 'the lot',
					),
				exitCode: 1,
			}
		case 'notUndone':
			return {
				refusal: LANDING_LINES.mergeNotUndone
					.replace('{label}', () => label)
					.replace('{reason}', () => merged.reason),
				exitCode: NOT_UNDONE_EXIT_CODE,
			}
		case 'failed':
			return {
				refusal: LANDING_LINES.mergeFailed
					.replace('{label}', () => label)
					.replace('{reason}', () => merged.reason),
				exitCode: 1,
			}
	}
}

/** A linear lot rebased onto origin's tip (`rebaseOnto`), each answer in the landing's words. */
function rebaseOntoOrigin(params: {
	worktree: string
	base: string
	originTip: string
}): OriginMove {
	const { base, originTip } = params
	const rebased = rebaseOnto({ worktree: params.worktree, onto: originTip, upstream: originTip })
	if (rebased.kind === 'done')
		return {
			line: LANDING_LINES.rebased
				.replace('{base}', () => base)
				.replace('{commit}', originTip.slice(0, SHORT_SHA_LENGTH)),
			wrote: rebased.wrote,
		}
	if (rebased.kind === 'failed')
		return {
			refusal: LANDING_LINES.rebaseFailed
				.replace('{base}', () => base)
				.replace('{reason}', () => rebased.reason),
			exitCode: 1,
		}
	const named = rebased.files.length > 0 ? rebased.files.join(', ') : 'the lot'
	if (rebased.kind === 'notUndone')
		return {
			refusal: LANDING_LINES.rebaseNotUndone
				.replace('{base}', () => base)
				.replace('{files}', () => named)
				.replace('{reason}', () => rebased.reason),
			exitCode: NOT_UNDONE_EXIT_CODE,
		}
	return {
		refusal: LANDING_LINES.conflict
			.replaceAll('{base}', () => base)
			.replace('{files}', () => named),
		exitCode: 1,
	}
}

/**
 * Every move of this landing undone (`git reset --keep` to the head the landing started from), after a commit a move
 * wrote was refused: `lines`, then the moves-undone line, exit 1 (a branch that moved since the move left it is not
 * reset: `lines`, then the head-moved line, the lane's commit kept); a reset that fails says so (the moves-not-undone
 * line naming the entry head, exit 2). Nothing pushed either way.
 */
function undoMoves(params: {
	worktree: string
	branch: string
	entryHead: string
	/** The head the move left, the one the hold judged: a branch that is anywhere else now holds a commit of the lane. */
	movedHead: string
	lines: readonly string[]
}): LandingResult {
	// a commit made while the hold ran is the lane's: the reset would drop it, so the landing leaves the branch alone
	const moved = headMovedRefusal({
		worktree: params.worktree,
		branch: params.branch,
		expected: params.movedHead,
		kind: 'after',
	})
	if (moved !== undefined) return { ...moved, lines: [...params.lines, ...moved.lines] }
	const reset = spawnSync('git', ['reset', '--quiet', '--keep', params.entryHead], {
		cwd: params.worktree,
		encoding: 'utf8',
	})
	if (reset.status !== 0) {
		const entry = params.entryHead.slice(0, SHORT_SHA_LENGTH)
		const notUndone = LANDING_LINES.moveNotUndone
			.replaceAll('{entry}', () => entry)
			.replace('{reason}', () => firstLineOf({ ...reset, timedOut: false }))
		return { exitCode: NOT_UNDONE_EXIT_CODE, lines: [...params.lines, notUndone] }
	}
	return { exitCode: 1, lines: [...params.lines, LANDING_LINES.moveUndone] }
}

/**
 * The refusal of a lot whose HEAD origin's base already holds (no commit of its own to land); undefined when it holds
 * one, or origin has no such base.
 */
function nothingBeyondBase(params: {
	worktree: string
	branch: string
	base: string
	head: string
}): string | undefined {
	const { worktree } = params
	const originBase = `${ORIGIN_BRANCH_REF_PREFIX}${params.base}`
	if (
		tryReadGit({ root: worktree, args: ['rev-parse', '--verify', '--quiet', originBase] }) ===
		undefined
	)
		return undefined
	if (!isAncestorCommit({ root: worktree, ancestor: params.head, descendant: originBase }))
		return undefined
	const { head } = params
	return NOTHING_BEYOND_BASE_LINE.replace('{branch}', () => params.branch)
		.replace('{base}', () => params.base)
		.replace('{head}', head.slice(0, SHORT_SHA_LENGTH))
}

/**
 * The head the push's lease expects on origin: the one the lot's last push recorded (`landing.json`, written right
 * after each push), else origin's branch when origin's base holds it (it carries no work: an earlier push of a
 * landing that opened no change request), else none (the branch must not exist on origin).
 */
function leaseOf(params: {
	worktree: string
	branch: string
	base: string
	lotFolder: string
}): string {
	const { worktree, branch } = params
	const raw = readRawLanding({ lotFolder: params.lotFolder })
	if (raw?.branch === branch && typeof raw.head === 'string') return raw.head
	const remote = tryReadGit({
		root: worktree,
		args: ['rev-parse', '--verify', '--quiet', `${ORIGIN_BRANCH_REF_PREFIX}${branch}`],
	})?.trim()
	if (remote === undefined) return ''
	return isAncestorCommit({
		root: worktree,
		ancestor: remote,
		descendant: `${ORIGIN_BRANCH_REF_PREFIX}${params.base}`,
	})
		? remote
		: ''
}

/**
 * The head just pushed kept in `landing.json`, whole or not at all: its other fields kept for the same branch, dropped
 * for another (a change request number and its url of another branch are not this landing's).
 */
function recordPushedHead(params: { lotFolder: string; branch: string; head: string }): void {
	const existing = readRawLanding({ lotFolder: params.lotFolder })
	const raw = existing?.branch === params.branch ? existing : {}
	replaceWhole({
		path: join(params.lotFolder, LANDING_FILE),
		text: `${JSON.stringify({ ...raw, schema: LANDING_SCHEMA, branch: params.branch, head: params.head }, null, 2)}\n`,
	})
}

/**
 * Pushes the lot's branch with a lease pinned to `expected` (the head its last landing pushed; empty: the branch must
 * not exist on origin), never a prompt; git's first line when it refuses.
 */
function pushLot(params: {
	worktree: string
	branch: string
	expected: string
	/** The head the landing judged: the commit sent, never the branch's tip at push time. */
	head: string
}): string | undefined {
	const ref = `refs/heads/${params.branch}`
	const push = spawnSync(
		'git',
		[
			'push',
			'--quiet',
			`--force-with-lease=${ref}:${params.expected}`,
			'origin',
			`${params.head}:${ref}`,
		],
		{
			cwd: params.worktree,
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'pipe'],
			env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
		},
	)
	if (push.status === 0) {
		setUpstream(params)
		return undefined
	}
	// git writes `To <remote>` first: the rejected line says why
	return (
		PUSH_REJECTED_PATTERN.exec(push.stderr)?.[0]?.trim() ??
		(push.stderr.trim().split('\n').at(-1) || `exit ${push.status}`)
	)
}

/** The branch's upstream set to origin's (a push of a sha sets none); a failure never refuses the landing. */
function setUpstream(params: { worktree: string; branch: string }): void {
	spawnSync(
		'git',
		['branch', '--quiet', `--set-upstream-to=origin/${params.branch}`, params.branch],
		{
			cwd: params.worktree,
			encoding: 'utf8',
		},
	)
}

/** A new change request of the lot, a draft, with its text (titled with the lot's message). */
function openLot(params: {
	worktree: string
	branch: string
	base: string
	host: HostAdapter
	text: ChangeRequestText
}): ChangeRequest | { refusal: string } {
	return params.host.openChangeRequest({
		root: params.worktree,
		branch: params.branch,
		base: params.base,
		title: params.text.title,
		body: params.text.body,
		draft: true,
	})
}

/**
 * The lot's text rendered from its records on the tree just pushed (`prepareChangeRequest`, the template's parts) over the
 * known change request's body (`renderChangeRequest`: the person's part carried, a line it would drop refused) and what
 * it was rendered from; the refusal of records that no longer pass, a sent record unread or a body it would cut.
 */
function renderedText(params: {
	worktree: string
	/** The ref the lot's changes are read against: origin's base (the lot base reads its parent's line itself). */
	baseRef: string
	lotFolder: string
	known: ChangeRequest | undefined
}): { text: ChangeRequestText; prepared: PreparedChangeRequest } | { refusal: string } {
	const prepared = prepareChangeRequest({
		lotFolder: params.lotFolder,
		worktree: params.worktree,
		baseRef: params.baseRef,
	})
	if ('refusal' in prepared) return prepared
	const record =
		params.known === undefined
			? { sent: undefined }
			: readSentBody({ lotFolder: params.lotFolder, changeRequest: params.known.number })
	if ('refusal' in record) return record
	const text = renderChangeRequest({ ...prepared, current: params.known?.body, sent: record.sent })
	return 'refusal' in text ? text : { text, prepared }
}

/**
 * The lot's text sent to its reused change request (`sendWithRecord`: read again, rendered over that body, recorded,
 * edited when it reads otherwise), its line saying so; the refusal of the read, the render, the record or the host.
 */
function editLot(params: {
	worktree: string
	host: HostAdapter
	lotFolder: string
	prepared: PreparedChangeRequest
	changeRequest: ChangeRequest
}): { line?: string } | { refusal: string } {
	const sent = sendWithRecord(params)
	if ('refusal' in sent) return sent
	if (!sent.sent) return {}
	return {
		line: fillMessage({
			template: LANDING_LINES.updated,
			values: {
				...hostNounsOf({ root: params.worktree }),
				number: String(params.changeRequest.number),
			},
		}),
	}
}

/**
 * After the push: a change request just opened gets its lines recorded under its new number, a reused one the lot's text
 * (`editLot`); the line of either refusal says the head is out and running lot land again finishes it.
 */
function sentAfterPush(params: {
	lot: string
	worktree: string
	host: HostAdapter
	lotFolder: string
	known: ChangeRequest | undefined
	changeRequest: ChangeRequest
	prepared: PreparedChangeRequest
	text: ChangeRequestText
	head: string
}): { line?: string } | { refusal: string } {
	const opened = params.known === undefined
	const unrecorded = opened
		? recordSent({
				lotFolder: params.lotFolder,
				template: params.prepared.template,
				body: params.text.body,
				changeRequest: params.changeRequest.number,
			})
		: undefined
	const edited = opened ? (unrecorded ?? {}) : editLot(params)
	if (!('refusal' in edited)) return edited
	return {
		refusal: fillMessage({
			template: opened ? LANDING_LINES.openedUnrecorded : LANDING_LINES.bodyRefused,
			values: {
				...hostNounsOf({ root: params.worktree }),
				number: String(params.changeRequest.number),
				head: params.head.slice(0, SHORT_SHA_LENGTH),
				reason: edited.refusal,
				lot: params.lot,
			},
		}),
	}
}

/** The landing record of the lot (`landing.json` in its store folder). */
function writeLanding(params: {
	lotFolder: string
	changeRequest: ChangeRequest
	branch: string
	head: string
	now: Date
}): void {
	const record: LandingRecord = {
		schema: LANDING_SCHEMA,
		number: params.changeRequest.number,
		url: params.changeRequest.url,
		branch: params.branch,
		head: params.head,
		at: params.now.toISOString(),
	}
	// whole or not at all: a crash mid-write never truncates the record
	replaceWhole({
		path: join(params.lotFolder, LANDING_FILE),
		text: `${JSON.stringify(record, null, 2)}\n`,
	})
}

/**
 * The design gate of a store lot's landing (DESIGN-GATE section 3): its base snapshot recorded again at `baseRef`, then
 * its design held at the lot base of the rebased worktree over origin's `base`; undefined for a folder that is no store lot, or when
 * the design lets the lot go on.
 */
function landingDesignRefusalOf(params: {
	lotFolder: string
	worktree: string
	base: string
	baseRef: string
}): string | undefined {
	const { lotFolder, worktree } = params
	if (readIdentity({ lotFolder }) === undefined) return undefined
	recordBaseDeclared({ lotFolder, root: worktree, ref: params.baseRef })
	const base = landingBaseOf({ lotFolder, worktree, base: params.base })
	if ('refusal' in base) return base.refusal
	return designGateOf({ lotFolder, root: worktree, base: base.commit, verb: 'land' }).refusal
}

/**
 * The holds of a store lot's committed work, its lot base over origin's `base` against HEAD (work in progress does not land): its scope
 * (SAFE 3.4), then its commits naming no coding-agent host and holding no forbidden word (LEH-SKW A6); the first
 * refusal's lines, or undefined for a folder that is no store lot or work both holds let through. A base that cannot
 * be read refuses with its reason.
 * The entry check: read before any move, on origin as just fetched, where the design hold reads
 * after it for the moved base's shared areas; the commits a move writes are held again by `movedCommitsRefusalOf`.
 */
function landingHoldRefusalOf(params: {
	lotFolder: string
	worktree: string
	base: string
}): string[] | undefined {
	const { lotFolder, worktree } = params
	if (readIdentity({ lotFolder }) === undefined) return undefined
	const base = landingBaseOf(params)
	if ('refusal' in base) return [base.refusal]
	const scope = landingScopeRefusalOf({
		lotFolder,
		worktree,
		base: base.commit,
		openParent: base.openParent,
	})
	if (scope !== undefined) return scope
	const commits = readLotCommits({ root: worktree, base: base.commit })
	const faulty = commitFaultRefusalOf({ worktree, commits, range: { base: base.commit } })
	if (faulty !== undefined) return [faulty]
	const named = landingNameRefusalOf({ lotFolder, worktree, base: base.commit, commits })
	return named === undefined ? undefined : [named]
}

/**
 * The lot base of a landing: `lotBaseOf` over origin's `base`, its stack parent read from that lot's record. Neither
 * the lot's settings nor a local base branch is read.
 */
function landingBaseOf(params: {
	lotFolder: string
	worktree: string
	base: string
}): LandingBase | { refusal: string } {
	const { lotFolder, worktree } = params
	const parent = readStackParent({ lotFolder, root: worktree })
	if (parent !== undefined && 'refusal' in parent) return refusedBase(parent.refusal)
	const read = lotBaseOf({
		root: worktree,
		head: 'HEAD',
		baseRef: `${ORIGIN_BRANCH_REF_PREFIX}${params.base}`,
		...(parent !== undefined && { parent }),
	})
	if ('refusal' in read) return refusedBase(read.refusal)
	const record = readStack({ lotFolder })
	if (parent === undefined || parent.landing.kind === 'merged' || record === undefined)
		return { commit: read.forkPoint }
	return 'damage' in record
		? refusedBase(record.damage)
		: { commit: read.forkPoint, openParent: { lot: record.parent, branch: parent.branch } }
}

function refusedBase(reason: string): { refusal: string } {
	return { refusal: LANDING_LINES.unrendered.replace('{reason}', () => reason) }
}

/**
 * The scope held again just before the push: from the merge-base with origin's `base`, or on an open parent from the
 * parent's branch as origin holds it. Undefined for a folder that is no store lot or work the scope covers.
 */
function movedScopeRefusalOf(params: {
	lotFolder: string
	worktree: string
	base: string
	stack: StackLanding | undefined
}): string[] | undefined {
	const { lotFolder, worktree, stack } = params
	if (readIdentity({ lotFolder }) === undefined) return undefined
	const record = readStack({ lotFolder })
	const openParent =
		stack !== undefined && !stack.parentMerged && record !== undefined && !('damage' in record)
			? { lot: record.parent, branch: stack.changeRequestBase }
			: undefined
	const read = lotBaseOf({
		root: worktree,
		head: 'HEAD',
		baseRef: `${ORIGIN_BRANCH_REF_PREFIX}${params.base}`,
		...(openParent !== undefined && {
			parent: { branch: openParent.branch, landing: { kind: 'unlanded' } },
			pushed: true,
		}),
	})
	if ('refusal' in read) return [refusedBase(read.refusal).refusal]
	return landingScopeRefusalOf({ lotFolder, worktree, base: read.forkPoint, openParent })
}

/**
 * The commit holds of a store lot run again on the commits a move wrote (`range`: land's merge commit alone, or the
 * commits a rebase replayed): no coding-agent host and no forbidden word (`commitFaultRefusalOf`), then no model
 * name in their messages; the first refusal's lines, or undefined for a folder that is no store lot or commits both
 * holds let through. The scope and `changes/` holds are not run again: after a merge they would read origin's files.
 */
function movedCommitsRefusalOf(params: {
	lotFolder: string
	worktree: string
	range: string
}): string[] | undefined {
	const { lotFolder, worktree } = params
	if (readIdentity({ lotFolder }) === undefined) return undefined
	const range = { range: params.range }
	const commits = readLotCommits({ root: worktree, ...range })
	const faulty = commitFaultRefusalOf({ worktree, commits, range })
	if (faulty !== undefined) return [faulty]
	const known = landingNamesOf({ lotFolder })
	if ('refusal' in known) return [LANDING_LINES.unrendered.replace('{reason}', () => known.refusal)]
	const fault = commitNameFault({ names: known.names, commits })
	return fault === undefined
		? undefined
		: [nameRefusalOf({ fault, nouns: hostNounsOf({ root: worktree }), lotFolder })]
}

/**
 * The model-name holds of a store lot's committed texts since `base`: its commit messages, then its `changes/` entries
 * added or edited, each held to the tier map's names and the names its stations recorded; the first refusal, or
 * undefined when none names one. A record of names that cannot be read refuses, nothing pushed.
 */
function landingNameRefusalOf(params: {
	lotFolder: string
	worktree: string
	base: string
	commits: readonly LotCommit[]
}): string | undefined {
	const { lotFolder, worktree } = params
	const known = landingNamesOf({ lotFolder })
	if ('refusal' in known) return LANDING_LINES.unrendered.replace('{reason}', () => known.refusal)
	const { names } = known
	const nouns = hostNounsOf({ root: worktree })
	const fault =
		commitNameFault({ names, commits: params.commits }) ??
		changesNameFault({ names, entries: changeEntriesOf({ worktree, base: params.base }) })
	return fault === undefined ? undefined : nameRefusalOf({ fault, nouns, lotFolder })
}

/** The `changes/` entries the lot adds or edits since `base`, read at HEAD in path order (a deleted one is not read). */
function changeEntriesOf(params: { worktree: string; base: string }): LandingChangeEntry[] {
	return listLotChangePaths({ root: params.worktree, from: params.base, to: 'HEAD' })
		.filter((file) => FRAGMENT_PATTERN.test(file))
		.flatMap(function entryAtHead(file) {
			const text = tryReadGit({ root: params.worktree, args: ['show', `HEAD:${file}`] })
			return text === undefined ? [] : [{ file, text }]
		})
}

/**
 * The scope hold of a store lot's landing (SAFE 3.4): its committed work since `base`, held to its effective scope;
 * the refusal's lines (for a lot on an open parent, where it was measured from), or undefined for work the scope
 * covers.
 */
function landingScopeRefusalOf(params: {
	lotFolder: string
	worktree: string
	base: string
	openParent: LandingBase['openParent']
}): string[] | undefined {
	const { lotFolder, worktree, openParent } = params
	const paths = listLotChangePaths({ root: worktree, from: params.base, to: 'HEAD' })
	const packagePaths = packagePathsOf({ root: workTreeTopOf(worktree) ?? worktree })
	const refusal = scopeGuardOf({ lotFolder, paths, packagePaths })
	if (refusal === undefined) return undefined
	const lines = scopeRefusalLinesOf(refusal)
	if (openParent === undefined) return lines
	const measured = fillMessage({
		template: LANDING_LINES.parentMeasured,
		values: { parentBranch: openParent.branch, parent: openParent.lot },
	})
	return [...lines, measured]
}

/**
 * The refusal of a landing whose `commits` (read from `range`) name a coding-agent host or hold a forbidden word: the
 * first fault (`lotCommitFaults`), its commit, field and value; undefined when none does.
 */
function commitFaultRefusalOf(params: {
	worktree: string
	commits: readonly LotCommit[]
	range: LotCommitsRange
}): string | undefined {
	const [fault] = lotCommitFaults({
		root: params.worktree,
		commits: params.commits,
		...params.range,
	})
	if (fault === undefined) return undefined
	return fillMessage({
		template: COMMIT_FAULT_LANDING_LINE,
		values: { sha: fault.sha.slice(0, SHORT_SHA_LENGTH), field: fault.field, value: fault.value },
	})
}

function refused(line: string): LandingResult {
	return { exitCode: 1, lines: [line] }
}

/** The line naming the change request a landing reused (`known`) or opened, in the host's noun. */
function openedLineOf(params: {
	known: boolean
	changeRequest: ChangeRequest
	worktree: string
}): string {
	return fillMessage({
		template: params.known ? LANDING_LINES.existing : LANDING_LINES.opened,
		values: {
			...hostNounsOf({ root: params.worktree }),
			number: String(params.changeRequest.number),
			url: params.changeRequest.url,
		},
	})
}
