/** What `gh` writes for the open pull requests, a pull request's checks, line comments and queue, read into the host's types. */
import { fillMessage } from '../../knowledge/standard/fill-message.ts'
import { HOST_OPEN_LIMIT } from '../host.constants.ts'
import {
	CHECK_RUN_ID_PATTERN,
	COMPLETED_STATUS,
	GITHUB_PROBE_TEXTS,
	GITHUB_QUEUE_NOUNS,
	PASSING_CONCLUSIONS,
	PASSING_STATUS_STATE,
	PENDING_STATUS_STATES,
	STATUS_CONTEXT_TYPE,
} from './github.constants.ts'

import type {
	CheckRead,
	HostRefusal,
	ChangeRequestChecks,
	ListedChangeRequest,
	QueueKind,
	QueueSupport,
	ReviewComment,
} from '../host.types.ts'

/** The refusal of a repository with more open pull requests than a list read takes. */
export function tooManyOpenRefusal(): string {
	return fillMessage({
		template: GITHUB_PROBE_TEXTS.tooManyOpen,
		values: { limit: String(HOST_OPEN_LIMIT) },
	})
}

/**
 * The open pull requests of `gh pr list --json`, by number; the whole read refused for a text that is not that list,
 * for more than the limit, and for an entry with a field missing or mistyped (never a partial list).
 *
 * @intent list a repository's open pull requests
 * @internal
 */
export function openListOf(params: { text: string }): ListedChangeRequest[] | HostRefusal {
	const notTheList = {
		refusal: fillMessage({
			template: GITHUB_PROBE_TEXTS.notTheJson,
			values: { text: params.text.slice(0, 80) },
		}),
	}
	const entries = arrayOf(params.text)
	if (entries === undefined) return notTheList
	if (entries.length > HOST_OPEN_LIMIT) return { refusal: tooManyOpenRefusal() }
	const listed = entries.map(listedOf).filter((each) => each !== undefined)
	if (listed.length !== entries.length) return notTheList
	return listed.sort((first, second) => first.number - second.number)
}

/** One entry of the open list; undefined when a field is missing or of the wrong type. */
function listedOf(entry: unknown): ListedChangeRequest | undefined {
	const { number, url, title, isDraft, headRefOid, headRefName, baseRefName } = Object(
		entry,
	) as Record<string, unknown>
	if (
		typeof number !== 'number' ||
		typeof title !== 'string' ||
		typeof isDraft !== 'boolean' ||
		!isFilledText(url) ||
		!isFilledText(headRefOid) ||
		!isFilledText(headRefName) ||
		!isFilledText(baseRefName)
	)
		return undefined
	return {
		number,
		url,
		title,
		draft: isDraft,
		head: headRefOid,
		branch: headRefName,
		base: baseRefName,
	}
}

/** Whether a value is a non-empty string. */
function isFilledText(value: unknown): value is string {
	return typeof value === 'string' && value !== ''
}

/** The text read as a JSON array; undefined otherwise. */
function arrayOf(text: string): unknown[] | undefined {
	try {
		const parsed: unknown = JSON.parse(text)
		return Array.isArray(parsed) ? parsed : undefined
	} catch {
		return undefined
	}
}

/**
 * The checks of `gh pr view --json headRefOid,statusCheckRollup`: failing when one failed, else pending when one runs,
 * else green; none when the head has no check (never read as green). A check run again counts by its newest run only
 * (the rollup keeps the runs it superseded). Each check carries its outcome, its page and the run of that page.
 *
 * @intent tell whether a pull request's head passed its checks
 * @internal
 */
export function checksOf(params: { text: string }): ChangeRequestChecks | HostRefusal {
	const parsed = objectOf(params.text)
	if (parsed === undefined || typeof parsed.headRefOid !== 'string')
		return { refusal: `gh pr view: no head in ${params.text.slice(0, 80)}` }
	const checks = newestRuns(
		Array.isArray(parsed.statusCheckRollup) ? parsed.statusCheckRollup : [],
	).map(checkReadOf)
	const failing = namesOf({ checks, outcome: 'failing' })
	const pending = namesOf({ checks, outcome: 'pending' })
	const state =
		failing.length > 0
			? 'failing'
			: pending.length > 0
				? 'pending'
				: checks.length === 0
					? 'none'
					: 'green'
	return { head: parsed.headRefOid, state, failing, pending, checks }
}

/**
 * A rollup entry as one check: its name (a commit status's context), its outcome, its page (a check run's details, a
 * commit status's target) and the run of that page when it names one.
 */
function checkReadOf(check: Record<string, unknown>): CheckRead {
	const page = check.detailsUrl ?? check.targetUrl
	const url = typeof page === 'string' && page !== '' ? page : undefined
	const run = url === undefined ? undefined : CHECK_RUN_ID_PATTERN.exec(url)?.[1]
	return {
		name: String(check.name ?? check.context ?? ''),
		outcome: outcomeOf(check),
		...(run !== undefined && { run }),
		...(url !== undefined && { url }),
	}
}

/** The names of the checks that ended with `outcome`, in their order. */
function namesOf(params: {
	checks: readonly CheckRead[]
	outcome: CheckRead['outcome']
}): string[] {
	return params.checks
		.filter((check) => check.outcome === params.outcome)
		.map((check) => check.name)
}

/**
 * The comments of `gh api .../comments --jq`, one JSON object per line; a line that is no comment refuses the whole
 * list (never a partial one).
 *
 * @intent read a pull request's line comments
 * @internal
 */
export function reviewCommentsOf(params: { text: string }): ReviewComment[] | HostRefusal {
	const comments: ReviewComment[] = []
	for (const line of params.text.split('\n')) {
		if (line.trim() === '') continue
		const parsed = objectOf(line)
		if (
			parsed === undefined ||
			typeof parsed.id !== 'number' ||
			typeof parsed.path !== 'string' ||
			typeof parsed.body !== 'string'
		)
			return { refusal: `gh api: not a review comment: ${line.slice(0, 80)}` }
		comments.push({
			id: parsed.id,
			path: parsed.path,
			...(typeof parsed.line === 'number' && { line: parsed.line }),
			body: parsed.body,
			...(typeof parsed.replyTo === 'number' && { replyTo: parsed.replyTo }),
		})
	}
	return comments
}

/**
 * The rollup's entries as objects, one per check: a check run by its workflow and name, a commit status by its
 * context; of several runs of one check the newest kept (`isNewer`), in the order first met.
 */
function newestRuns(rollup: unknown[]): Record<string, unknown>[] {
	const newest = new Map<string, Record<string, unknown>>()
	for (const entry of rollup) {
		const check =
			typeof entry === 'object' && entry !== null ? (entry as Record<string, unknown>) : {}
		const key =
			check.__typename === STATUS_CONTEXT_TYPE
				? `${STATUS_CONTEXT_TYPE}:${String(check.context ?? '')}`
				: `${String(check.workflowName ?? '')}:${String(check.name ?? '')}`
		const kept = newest.get(key)
		if (kept === undefined || isNewer({ check, than: kept })) newest.set(key, check)
	}
	return [...newest.values()]
}

/**
 * Whether `check` is a newer run than `than`: a run not completed yet (queued again, maybe without a start time) is
 * newer than a completed one; else the one started (else completed) later, the later in the rollup on a tie.
 */
function isNewer(params: {
	check: Record<string, unknown>
	than: Record<string, unknown>
}): boolean {
	const running = isRunning(params.check)
	if (running !== isRunning(params.than)) return running
	return timeOf(params.check) >= timeOf(params.than)
}

/** Whether a rollup entry is a check run not completed yet. */
function isRunning(check: Record<string, unknown>): boolean {
	return check.__typename !== STATUS_CONTEXT_TYPE && check.status !== COMPLETED_STATUS
}

/** When a run started, else completed (ISO time, compared as text); empty when neither is given. */
function timeOf(check: Record<string, unknown>): string {
	return String(check.startedAt ?? check.completedAt ?? '')
}

/** A rollup entry's outcome: a commit status by its state, a check run by its status and conclusion. */
function outcomeOf(check: Record<string, unknown>): 'passed' | 'failing' | 'pending' {
	if (check.__typename === STATUS_CONTEXT_TYPE) {
		const state = String(check.state ?? '')
		if (state === PASSING_STATUS_STATE) return 'passed'
		return PENDING_STATUS_STATES.includes(state) ? 'pending' : 'failing'
	}
	if (check.status !== COMPLETED_STATUS) return 'pending'
	return PASSING_CONCLUSIONS.includes(String(check.conclusion)) ? 'passed' : 'failing'
}

/** The text read as a JSON object; undefined otherwise. */
function objectOf(text: string): Record<string, unknown> | undefined {
	try {
		const parsed: unknown = JSON.parse(text)
		return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
			? (parsed as Record<string, unknown>)
			: undefined
	} catch {
		return undefined
	}
}

/**
 * The queue a pull request's base offers, from the queue settings query: its merge queue, else the repository's
 * auto-merge, else none; a refusal when the text is not what gh writes.
 */
export function queueSupportOf(params: { text: string }): QueueSupport | HostRefusal {
	try {
		const parsed = JSON.parse(params.text) as {
			autoMergeAllowed?: unknown
			pullRequest?: { isMergeQueueEnabled?: unknown } | null
		}
		const kind: QueueKind =
			parsed.pullRequest?.isMergeQueueEnabled === true
				? 'queue'
				: parsed.autoMergeAllowed === true
					? 'auto-merge'
					: 'none'
		return { kind, noun: GITHUB_QUEUE_NOUNS[kind] }
	} catch {
		return { refusal: `gh api graphql: not the JSON it writes: ${params.text.slice(0, 80)}` }
	}
}
