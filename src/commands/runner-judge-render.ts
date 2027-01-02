/** What `runner judge` says of a run: its lines and its `--json` object. */
import { isLineOf, lineCountOf, placeOf } from '../factory/judgement/judgement-answer.ts'
import { outcomeTextOf } from '../factory/runner/station/outcome-text.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import {
	FAULT_SEPARATOR,
	JUDGEMENT_DURATION_DECIMALS,
	JUDGEMENT_LINES,
	LINE_BREAK_PATTERN,
	LISTED_RESULT_WORDS,
	SHORT_HASH_LENGTH,
	UNPROVEN_REASONS,
} from './runner-judge.constants.ts'
import { tokenWordOf } from './runner-render.ts'
import { RUNNER_LINES } from './runner.constants.ts'

import type { RunnerJudgement } from '../factory/json-schema/generated/runner.schema.generated.ts'
import type { JudgementReport, SettledClaim } from '../factory/judgement/judgement.types.ts'
import type { RunnerVocabulary } from '../factory/runner/station/station-run.types.ts'

/** The lines of a run, one entry per printed line: no text of the agent can start a line or reach the terminal raw. */
export function judgementLinesOf(params: {
	report: JudgementReport
	vocabulary: RunnerVocabulary
}): string[] {
	const { report, vocabulary } = params
	const { refused, refusedLooks, notRecorded } = report

	const lines = [
		headerLineOf({ report }),
		...endLinesOf({ report }),
		'',
		JUDGEMENT_LINES.approvesNothing,
		...(refusedLooks > 0
			? [
					fillMessage({
						template: JUDGEMENT_LINES.looksRefused,
						values: { count: String(refusedLooks) },
					}),
				]
			: []),
		...(refused !== undefined
			? [
					fillMessage({
						template: JUDGEMENT_LINES.answerRefused,
						values: { faults: refused.join(FAULT_SEPARATOR) },
					}),
				]
			: []),
		...(notRecorded !== undefined
			? [
					fillMessage({
						template: JUDGEMENT_LINES.notRecorded,
						values: { why: notRecorded.join(FAULT_SEPARATOR) },
					}),
				]
			: []),
		costLineOf({ report }),
	]

	return lines.map((line) => vocabulary.escape(line.replace(LINE_BREAK_PATTERN, ' ')))
}

/** The `--json` object of a run, its texts as the run holds them. */
export function judgementObjectOf(params: { report: JudgementReport }): RunnerJudgement {
	const { report } = params
	const { kind, subject, tree, end, refused, refusedLooks, observation, notRecorded } = report
	return {
		schema: 1,
		kind: 'judgement',
		judgementKind: kind.name,
		kindHash: kind.hash,
		file: subject.name,
		fileHash: subject.hash,
		head: tree.head,
		changed: tree.changed,
		...end,
		...(refused !== undefined && { refused }),
		refusedLooks,
		observation: { via: 'acp', ...observation },
		...(notRecorded !== undefined && { notRecorded }),
	}
}

function headerLineOf(params: { report: JudgementReport }): string {
	const { subject, tree } = params.report
	return fillMessage({
		template: JUDGEMENT_LINES.header,
		values: {
			file: subject.name,
			fileHash: subject.hash,
			repository: tree.root,
			head: tree.head.slice(0, SHORT_HASH_LENGTH),
			changed: tree.changed ? JUDGEMENT_LINES.changed : '',
		},
	})
}

/** What the end of the run gave: the counts and the claims that do not hold, or why there is no answer. */
function endLinesOf(params: { report: JudgementReport }): string[] {
	const { end, subject } = params.report

	if (end.state !== 'answered') {
		const why =
			end.state === 'failed'
				? outcomeTextOf({ outcome: end.outcome })
				: end.faults.join(FAULT_SEPARATOR)
		return [fillMessage({ template: JUDGEMENT_LINES.noAnswer, values: { why } })]
	}

	const lineCount = lineCountOf({ text: subject.text })
	const listed = end.claims.flatMap((claim) => listedLinesOf({ claim, lineCount }))
	return [countsLineOf({ claims: end.claims }), ...(listed.length > 0 ? ['', ...listed] : [])]
}

function countsLineOf(params: { claims: readonly SettledClaim[] }): string {
	const { claims } = params
	function countOf(settled: SettledClaim['settled']): string {
		return String(claims.filter((claim) => claim.settled === settled).length)
	}
	return fillMessage({
		template: JUDGEMENT_LINES.counts,
		values: {
			total: String(claims.length),
			holds: countOf('holds'),
			absent: countOf('absent'),
			differs: countOf('differs'),
			notFound: countOf('not-found'),
			unproven: countOf('unproven'),
		},
	})
}

/** The line of a claim that does not hold; none for one that is only counted. */
function listedLinesOf(params: { claim: SettledClaim; lineCount: number }): string[] {
	const { claim, lineCount } = params
	const { settled, at } = claim
	if (settled === 'holds' || settled === 'absent') return []
	return [
		fillMessage({
			template: JUDGEMENT_LINES.claim,
			values: {
				line: String(claim.line),
				result: LISTED_RESULT_WORDS[settled],
				claim: claim.claim,
				said: settled === 'unproven' ? unprovenReasonOf({ claim, lineCount }) : claim.note,
				place:
					at === undefined ? '' : fillMessage({ template: JUDGEMENT_LINES.place, values: { at } }),
			},
		}),
	]
}

/** Why the engine does not stand behind a claim, read back from the report. */
function unprovenReasonOf(params: { claim: SettledClaim; lineCount: number }): string {
	const { claim, lineCount } = params
	if (!isLineOf({ line: claim.line, count: lineCount })) return UNPROVEN_REASONS.noSuchLine
	if (claim.result === 'not-found' || claim.result === 'absent') return claim.note
	if (claim.at === undefined) return UNPROVEN_REASONS.noPlace
	return placeOf({ place: claim.at }) === undefined
		? UNPROVEN_REASONS.notAPlace
		: UNPROVEN_REASONS.placeOutside
}

/** What checked the file and what it cost. */
function costLineOf(params: { report: JudgementReport }): string {
	const { report } = params
	const { kind, observation } = report
	const { askedTier, servedModels, tokens, partial, durationMs } = observation
	return fillMessage({
		template: JUDGEMENT_LINES.cost,
		values: {
			kind: kind.name,
			kindHash: kind.hash.slice(0, SHORT_HASH_LENGTH),
			tier: askedTier,
			model: servedModels.length === 0 ? RUNNER_LINES.unknown : servedModels.join('+'),
			tokens: tokenWordOf({ tokens }),
			exactness: partial ? RUNNER_LINES.partial : RUNNER_LINES.exact,
			seconds: (durationMs / 1000).toFixed(JUDGEMENT_DURATION_DECIMALS),
		},
	})
}
