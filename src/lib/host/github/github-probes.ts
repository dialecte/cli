/** The GitHub vendor's live probes: one per read of its call table, and the probe-only reads. */
import { fillMessage } from '../../knowledge/standard/fill-message.ts'
import { readReviewCommentsWith } from './github-host.ts'
import { tooManyOpenRefusal } from './github-reads.ts'
import {
	GH_STACK_INSTALL,
	GITHUB_PROBE_TEXTS,
	GITHUB_SUBJECT_CALL,
	MERGED_STATE,
	NO_SUCH_BRANCH,
	ONE_PULL_REQUEST,
	REVIEW_PROBE,
} from './github.constants.ts'

import type {
	HostLine,
	HostProbe,
	HostRefusal,
	HostSubjectProbe,
	HostToolRun,
} from '../host.types.ts'
import type { GITHUB_CALLS } from './github-calls.constants.ts'
import type { GithubReadCall } from './github.types.ts'

/** The newest merged pull request's number, read with `gh pr list`; a refusal when gh fails or there is none. */
export function newestMergedPullRequest(params: {
	run: HostToolRun<typeof GITHUB_CALLS>
	root: string
}): { number: number } | HostRefusal {
	const answer = params.run({
		root: params.root,
		call: GITHUB_SUBJECT_CALL,
		options: { '--state': MERGED_STATE, '--limit': ONE_PULL_REQUEST },
	})
	if ('refusal' in answer) return answer
	const listed = listOf({ text: answer.output })
	if (listed === undefined)
		return {
			refusal: fillMessage({
				template: GITHUB_PROBE_TEXTS.notTheJson,
				values: { text: answer.output.slice(0, 80) },
			}),
		}
	const [first] = listed
	if (first === undefined) return { refusal: GITHUB_PROBE_TEXTS.nothingToProbe }
	return { number: first }
}

/** The numbers of a `gh pr list --json number` answer; undefined when the text is not that list. */
function listOf(params: { text: string }): number[] | undefined {
	try {
		const parsed: unknown = JSON.parse(params.text)
		if (!Array.isArray(parsed)) return undefined
		const numbers = parsed.map(function numberOf(entry: unknown) {
			return typeof entry === 'object' && entry !== null && 'number' in entry
				? entry.number
				: undefined
		})
		return numbers.every(function isNumber(each) {
			return typeof each === 'number'
		})
			? (numbers as number[])
			: undefined
	} catch {
		return undefined
	}
}

/** The newest merged pull request as the subject's line: a warning when there is none, an error when gh fails. */
function findMergedPullRequest(
	params: Parameters<HostSubjectProbe<typeof GITHUB_CALLS>>[0],
): ReturnType<HostSubjectProbe<typeof GITHUB_CALLS>> {
	const found = newestMergedPullRequest({ run: params.run, root: params.root })
	if ('refusal' in found)
		return {
			line: {
				status: found.refusal === GITHUB_PROBE_TEXTS.nothingToProbe ? 'warning' : 'error',
				subject: params.subject,
				detail: found.refusal,
			},
		}
	return {
		line: {
			status: 'ok',
			subject: params.subject,
			detail: fillMessage({
				template: GITHUB_PROBE_TEXTS.newestMerged,
				values: { number: String(found.number) },
			}),
		},
		changeRequest: found.number,
	}
}

/** The subject: the newest merged pull request, which the other probes read. */
export const GITHUB_SUBJECT: {
	call: typeof GITHUB_SUBJECT_CALL
	find: HostSubjectProbe<typeof GITHUB_CALLS>
} = {
	call: GITHUB_SUBJECT_CALL,
	find: findMergedPullRequest,
}

/** The warning of a read that needs a pull request when none was found. */
function needsPullRequest(params: { subject: string }): HostLine {
	return { status: 'warning', subject: params.subject, detail: GITHUB_PROBE_TEXTS.needsPullRequest }
}

/** The pull request read by number, then a branch that has none: it must read as no pull request. */
function probeViewPullRequest(params: Parameters<HostProbe<typeof GITHUB_CALLS>>[0]): HostLine {
	if (params.changeRequest === undefined) return needsPullRequest(params)
	const number = String(params.changeRequest)
	const read = params.host.readChangeRequest({ root: params.root, ref: number })
	if (read !== undefined && 'refusal' in read)
		return { status: 'error', subject: params.subject, detail: read.refusal }
	if (read === undefined)
		return {
			status: 'error',
			subject: params.subject,
			detail: fillMessage({ template: GITHUB_PROBE_TEXTS.pullRequestNone, values: { number } }),
		}
	const none = params.host.readChangeRequest({ root: params.root, ref: NO_SUCH_BRANCH })
	if (none !== undefined)
		return {
			status: 'error',
			subject: params.subject,
			detail: fillMessage({
				template: GITHUB_PROBE_TEXTS.noPullRequestTextChanged,
				values: { refusal: 'refusal' in none ? none.refusal : `#${none.number}` },
			}),
		}
	return {
		status: 'ok',
		subject: params.subject,
		detail: fillMessage({ template: GITHUB_PROBE_TEXTS.pullRequestRead, values: { number } }),
	}
}

/** The checks on the pull request's head, in any state. */
function probeViewChecks(params: Parameters<HostProbe<typeof GITHUB_CALLS>>[0]): HostLine {
	if (params.changeRequest === undefined) return needsPullRequest(params)
	const checks = params.host.readChecks({ root: params.root, number: params.changeRequest })
	if ('refusal' in checks)
		return { status: 'error', subject: params.subject, detail: checks.refusal }
	return {
		status: 'ok',
		subject: params.subject,
		detail: fillMessage({
			template: GITHUB_PROBE_TEXTS.checksRead,
			values: { number: String(params.changeRequest), state: checks.state },
		}),
	}
}

/** Whether the pull request is queued. */
function probeQueuedState(params: Parameters<HostProbe<typeof GITHUB_CALLS>>[0]): HostLine {
	return probeNumberedRead({
		params,
		read: (number) => params.host.readQueued({ root: params.root, number }),
		template: GITHUB_PROBE_TEXTS.queuedRead,
		valuesOf: (answer) => ({ queued: String(answer.queued) }),
	})
}

/**
 * One read of the probed pull request by its number: a warning when there is none to probe, an error carrying the
 * read's refusal, else an ok line from `template` with the number and `valuesOf` the answer.
 */
function probeNumberedRead<Answer extends object>(probe: {
	params: Parameters<HostProbe<typeof GITHUB_CALLS>>[0]
	read: (number: number) => Answer | HostRefusal
	template: string
	valuesOf: (answer: Answer) => Record<string, string>
}): HostLine {
	const { params } = probe
	if (params.changeRequest === undefined) return needsPullRequest(params)
	const answer = probe.read(params.changeRequest)
	if ('refusal' in answer)
		return { status: 'error', subject: params.subject, detail: answer.refusal }
	return {
		status: 'ok',
		subject: params.subject,
		detail: fillMessage({
			template: probe.template,
			values: { number: String(params.changeRequest), ...probe.valuesOf(answer) },
		}),
	}
}

// dialecte-allow duplicate-read: both probes share probeNumberedRead; each names its own read and line
/** The queue the probed pull request's base offers, through the adapter's own read. */
function probeQueueSettings(params: Parameters<HostProbe<typeof GITHUB_CALLS>>[0]): HostLine {
	return probeNumberedRead({
		params,
		read: (number) => params.host.readQueueKind({ root: params.root, number }),
		template: GITHUB_PROBE_TEXTS.queueKindRead,
		valuesOf: (answer) => ({ kind: answer.kind, noun: answer.noun }),
	})
}

/** The reference pull request's line comments, through the adapter's own read: one on a line and one reply at least. */
function probeReviewComments(params: Parameters<HostProbe<typeof GITHUB_CALLS>>[0]): HostLine {
	const comments = readReviewCommentsWith({
		run: params.run,
		root: params.root,
		values: REVIEW_PROBE,
	})
	if ('refusal' in comments)
		return { status: 'error', subject: params.subject, detail: comments.refusal }
	const values = {
		reference: `${REVIEW_PROBE.owner}/${REVIEW_PROBE.repo}#${REVIEW_PROBE.number}`,
		count: String(comments.length),
		lines: String(
			comments.filter(function onALine(comment) {
				return comment.line !== undefined
			}).length,
		),
		replies: String(
			comments.filter(function isReply(comment) {
				return comment.replyTo !== undefined
			}).length,
		),
	}
	if (values.lines === '0' || values.replies === '0')
		return {
			status: 'error',
			subject: params.subject,
			detail: fillMessage({ template: GITHUB_PROBE_TEXTS.commentKeysChanged, values }),
		}
	return {
		status: 'ok',
		subject: params.subject,
		detail: fillMessage({ template: GITHUB_PROBE_TEXTS.commentsRead, values }),
	}
}

/** Whether gh-stack answers: absent is a warning, stacks are then off. */
function probeStackHelp(params: Parameters<HostProbe<typeof GITHUB_CALLS>>[0]): HostLine {
	const support = params.host.probeStacks({ root: params.root })
	if (support.stacks)
		return { status: 'ok', subject: params.subject, detail: GITHUB_PROBE_TEXTS.stacksOn }
	return {
		status: 'warning',
		subject: params.subject,
		detail: fillMessage({ template: GITHUB_PROBE_TEXTS.stacksOff, values: { why: support.why } }),
		fix: GH_STACK_INSTALL,
	}
}

/** The open pull requests through the adapter's own read; more than the limit warns: gh answered and the lot verbs work. */
function probeOpenList(params: Parameters<HostProbe<typeof GITHUB_CALLS>>[0]): HostLine {
	const open = params.host.listOpenChangeRequests({ root: params.root })
	if ('refusal' in open)
		return {
			status: open.refusal === tooManyOpenRefusal() ? 'warning' : 'error',
			subject: params.subject,
			detail: open.refusal,
		}
	return {
		status: 'ok',
		subject: params.subject,
		detail: fillMessage({
			template: GITHUB_PROBE_TEXTS.openRead,
			values: { count: String(open.length) },
		}),
	}
}

/** One probe per other read call: a read that has none does not compile. */
export const GITHUB_PROBES: Record<
	Exclude<GithubReadCall, typeof GITHUB_SUBJECT_CALL>,
	HostProbe<typeof GITHUB_CALLS>
> = {
	viewPullRequest: probeViewPullRequest,
	viewChecks: probeViewChecks,
	queuedState: probeQueuedState,
	queueSettings: probeQueueSettings,
	reviewComments: probeReviewComments,
	stackHelp: probeStackHelp,
	listOpenPullRequests: probeOpenList,
}
