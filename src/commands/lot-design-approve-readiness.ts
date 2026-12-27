/**
 * The reader of `lot design --approve`: every check the verb makes before it writes anything, in the verb's order, so the
 * verb and the person queue's readiness judge an approval by the same code. It reads, and records nothing.
 */
import { dirname, resolve } from 'node:path'

import { resultOf } from '../lib/command-result.ts'
import { lotDeclaredHighReadOf } from '../lib/design/base-declared.ts'
import {
	designLineFits,
	hasDesignCopy,
	readDesignLines,
	sourceHashOf,
} from '../lib/design/design-records.ts'
import { lotDesignNeedOf } from '../lib/design/design-standing.ts'
import { designReviewsOf, misplacedLineOf } from '../lib/design/design-verdicts.ts'
import { DESIGN_LINE_SCHEMA, DESIGN_SHOWN_HASH_LENGTH } from '../lib/design/design.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { forbiddenWordRefusal } from '../lib/review-rounds/option-checks.ts'
import { commonFolderOfLotFolder } from '../lib/store/lot-records.ts'
import { PUBLIC_TEXT_REFUSAL } from '../lib/store/public-text.constants.ts'
import { folderPlanEntryIds, publicTextLabel } from '../lib/store/public-text.ts'
import { recordedByOf, signerRefusalOf } from '../lib/store/signer-rules.ts'
import { DESIGN_VERB, LOT_DESIGN_LINES, REVIEW_FILE_REFUSAL_LINES } from './lot-design.constants.ts'

import type { CommandResult } from '../lib/command-result.types.ts'
import type {
	DesignApprovedLine,
	DesignFileRefusal,
	DesignFileRefusalKind,
	DesignLine,
	DesignNeed,
	DesignRecordedLine,
	DesignReviews,
	VerdictFile,
	VerdictStanding,
} from '../lib/design/design.types.ts'
import type { BaseUnread } from '../lib/risk/risk.types.ts'
import type {
	DesignApprovalReadiness,
	DesignFileRoots,
	DesignLotPlace,
} from './lot-design.types.ts'

/**
 * Whether the last recorded content can be approved for the current need, resting on the saved reviews that pass exactly
 * that content: the refusal `lot design --approve` returns (nothing recorded, a changed source, reviews that do not
 * pass it, a base whose areas git cannot read, an approved line too long), or what the approval writes. Each review is
 * read once.
 */
export function designApprovalReadinessOf(params: {
	place: DesignLotPlace
	roots: DesignFileRoots
	by: string
	reason?: string
	verdicts: readonly string[]
	at: string
	/** The verb's words as typed, for the line a refused session hands a person. */
	words?: readonly string[]
}): DesignApprovalReadiness {
	const { place, roots } = params
	const byProblem = byRefusal({ ...params, form: 'design.approve', cwd: roots.cwd })
	if (byProblem !== undefined) return { refusal: lineOf({ exitCode: 2, line: byProblem }) }
	const recordedLines = readDesignLines({ lotFolder: place.lotFolder }).filter(isRecorded)
	const last = recordedLines.at(-1)
	if (last === undefined)
		return {
			refusal: lineOf({
				exitCode: 2,
				line: fillMessage({
					template: LOT_DESIGN_LINES.nothingRecorded,
					values: { lot: place.lot },
				}),
			}),
		}
	const recordedRefusal = sourceRefusalOf({ place, last })
	if (recordedRefusal !== undefined)
		return { refusal: lineOf({ exitCode: 2, line: recordedRefusal }) }
	const reviews = reviewsOf({
		last,
		recordedLines,
		named: params.verdicts.map(function resolved(file) {
			return resolve(roots.cwd, file)
		}),
		roots,
	})
	const refusals = approvalRefusalsOf({ reviews, last, lot: place.lot })
	if (refusals.length > 0) return { refusal: resultOf({ exitCode: 2, lines: refusals }) }
	const need = gitNeedOf(place)
	if ('unread' in need) return { refusal: baseUnreadRefusalOf(need) }
	const by = recordedByOf({ by: params.by })
	const line = approvedLineOf({ need, last, reviews, by, reason: params.reason, at: params.at })
	if (!designLineFits({ line }))
		return {
			refusal: lineOf({
				exitCode: 2,
				line: fillMessage({
					template: LOT_DESIGN_LINES.reviewTooMany,
					values: { count: String(reviews.standing.ready.length) },
				}),
			}),
		}
	return { ready: { last, reviews, by, line } }
}

/** Why the recorded source cannot be approved: it and its copy both gone, or it changed since; undefined when it can. */
function sourceRefusalOf(params: {
	place: DesignLotPlace
	last: DesignRecordedLine
}): string | undefined {
	const { place, last } = params
	const now = sourceHashOf(last.file)
	// a source gone is no refusal while the stored copy holds the text approved; with the copy gone too, nothing does
	if (now === undefined && !hasDesignCopy({ lotFolder: place.lotFolder, hash: last.hash }))
		return fillMessage({
			template: LOT_DESIGN_LINES.goneWithCopy,
			values: { file: last.file, lot: place.lot },
		})
	if (now !== undefined && now !== last.hash)
		return fillMessage({
			template: LOT_DESIGN_LINES.changedSinceRecorded,
			values: { file: last.file, lot: place.lot },
		})
	return undefined
}

/** The approved line of the last recorded content for the current need, with the reviews passing it. */
function approvedLineOf(params: {
	need: DesignNeed
	last: DesignRecordedLine
	reviews: DesignReviews
	by: string
	reason: string | undefined
	at: string
}): DesignApprovedLine {
	return {
		schema: DESIGN_LINE_SCHEMA,
		kind: 'approved',
		at: params.at,
		by: params.by,
		...(params.reason !== undefined && { reason: params.reason }),
		hash: params.last.hash,
		need: params.need.reasons,
		reviews: params.reviews.standing.ready.map(function reviewOf(file) {
			return { name: file.name, hash: file.hash }
		}),
	}
}

/** The saved reviews of the last recorded content: its folder's and the `named` ones, against the earlier hashes. */
export function reviewsOf(params: {
	last: DesignRecordedLine
	recordedLines: readonly DesignRecordedLine[]
	named: readonly string[]
	roots: DesignFileRoots
}): DesignReviews {
	const { last } = params
	return designReviewsOf({
		folder: dirname(last.file),
		recorded: last.file,
		recordedHash: last.hash,
		earlier: [
			...new Set(
				params.recordedLines.map(hashOf).filter(function isEarlier(hash) {
					return hash !== last.hash
				}),
			),
		],
		named: params.named,
		...params.roots,
	})
}

/**
 * Every reason the reviews do not let the approval through, at once: each named file refused, naming another hash or
 * naming it without a verdict; each review naming it that does not pass it; or, with none passing it, the folder gone
 * when it is, else the missing line and its hints.
 */
function approvalRefusalsOf(params: {
	reviews: DesignReviews
	last: DesignRecordedLine
	lot: string
}): string[] {
	const { reviews, last, lot } = params
	const hash = last.hash.slice(0, DESIGN_SHOWN_HASH_LENGTH)
	const named = [
		...reviews.refusals.map(function refusedLine(refusal) {
			return fileRefusalLine({ refusal, templates: REVIEW_FILE_REFUSAL_LINES })
		}),
		...reviews.namesOther.map(function otherLine(file) {
			return fillMessage({
				template: LOT_DESIGN_LINES.reviewNamesOther,
				values: { file, hash, lot },
			})
		}),
		...reviews.namedNoVerdict.map(function noVerdictLine(file) {
			return fillMessage({ template: LOT_DESIGN_LINES.reviewNoVerdict, values: { file, hash } })
		}),
	]
	const folder = dirname(last.file)
	const { standing } = reviews
	if (standing.state === 'ready') return named
	if (standing.state === 'blocked')
		return [
			...named,
			...standing.blocking.map(function blockingLine(file) {
				return blockingLineOf({ file, hash, lot })
			}),
		]
	if (reviews.folder === 'gone')
		return [
			...named,
			fillMessage({ template: LOT_DESIGN_LINES.reviewFolderGone, values: { folder } }),
		]
	return [
		...named,
		fillMessage({ template: LOT_DESIGN_LINES.reviewMissing, values: { hash, lot, folder } }),
		...hintLines({ standing, hash }),
	]
}

/** The refusal of one review that does not pass: the line it was not read for, else what it says. */
function blockingLineOf(params: { file: VerdictFile; hash: string; lot: string }): string {
	const { file, hash, lot } = params
	const misplaced = misplacedLineOf({ text: file.text })
	if (misplaced !== undefined)
		return fillMessage({
			template: LOT_DESIGN_LINES.reviewMisplaced,
			values: {
				name: file.name,
				key: misplaced.key,
				line: String(misplaced.line),
				review: file.hash.slice(0, DESIGN_SHOWN_HASH_LENGTH),
				hash,
				lot,
			},
		})
	return fillMessage({
		template: blockingTemplateOf({
			file,
			templates: {
				disagree: LOT_DESIGN_LINES.reviewDisagree,
				'open-fence': LOT_DESIGN_LINES.reviewOpenFence,
				other: LOT_DESIGN_LINES.reviewBlocking,
			},
		}),
		values: { name: file.name, verdict: file.read.verdict?.written ?? '', hash, lot },
	})
}

/** The hints after a missing verdict: each READY review of an earlier revision, each review naming it without a verdict. */
export function hintLines(params: { standing: VerdictStanding; hash: string }): string[] {
	const { standing, hash } = params
	return [
		...standing.earlierReady.map(function earlierLine(entry) {
			return fillMessage({
				template: LOT_DESIGN_LINES.hintEarlierReady,
				values: {
					name: entry.name,
					earlier: entry.hash.slice(0, DESIGN_SHOWN_HASH_LENGTH),
					hash,
				},
			})
		}),
		...standing.noVerdict.map(function noVerdictLine(name) {
			return fillMessage({ template: LOT_DESIGN_LINES.hintNoVerdict, values: { name, hash } })
		}),
	]
}

/** The template of a review that does not pass: its own for lines that disagree or an open fence, else the one naming the verdict. */
export function blockingTemplateOf(params: {
	file: VerdictFile
	templates: { disagree: string; 'open-fence': string; other: string }
}): string {
	const cause = params.file.read.verdict?.cause
	return cause === 'disagree' || cause === 'open-fence'
		? params.templates[cause]
		: params.templates.other
}

/** A design or review file's refusal as the line its kind names says it. */
export function fileRefusalLine(params: {
	refusal: DesignFileRefusal
	templates: Record<DesignFileRefusalKind, string>
}): string {
	return fillMessage({
		template: params.templates[params.refusal.refused],
		values: { file: params.refusal.file },
	})
}

/**
 * The refusal of a `--by` that may not sign the form (`signerRefusalOf`, first), of a `--by` or `--reason` holding a
 * forbidden word, or of a `--by` holding what a public record never holds (it reaches `review.jsonl` by kind, and the
 * card); undefined when none.
 */
export function byRefusal(params: {
	place: DesignLotPlace
	by: string
	reason?: string
	form: 'design.approve' | 'design.waive'
	cwd: string
	words?: readonly string[]
}): string | undefined {
	const { place, by } = params
	const signerRefusal = signerRefusalOf({
		form: params.form,
		verb: `lot ${DESIGN_VERB}`,
		by,
		line: params.words && {
			words: ['lot', DESIGN_VERB, ...params.words],
			cwd: params.cwd,
			lotFolder: place.lotFolder,
		},
	})
	if (signerRefusal !== undefined) return signerRefusal
	const words = forbiddenWordRefusal({
		root: commonFolderOfLotFolder(place.lotFolder),
		verb: DESIGN_VERB,
		options: [
			{ option: '--by', text: by },
			...(params.reason === undefined ? [] : [{ option: '--reason', text: params.reason }]),
		],
	})
	if (words !== undefined) return words
	const label = publicTextLabel({
		text: by,
		root: place.repository,
		ids: folderPlanEntryIds({ folder: place.lotFolder }),
	})
	return label === undefined
		? undefined
		: fillMessage({
				template: PUBLIC_TEXT_REFUSAL,
				values: { verb: DESIGN_VERB, option: '--by', label },
			})
}

/**
 * The lot's need, held to the shared areas a refusing verb reads: its base's through git; `unread` naming the read when
 * git cannot read the base's `package.json` (a need is never recorded or waived against fewer areas).
 */
export function gitNeedOf(place: DesignLotPlace): DesignNeed | { unread: BaseUnread } {
	const declared = lotDeclaredHighReadOf({ lotFolder: place.lotFolder })
	if ('unread' in declared) return declared
	return lotDesignNeedOf({ lotFolder: place.lotFolder, declaredHigh: declared.globs })
}

/** The refusal of a write whose need cannot be read: the unread line, exit 2, nothing written. */
export function baseUnreadRefusalOf(params: { unread: BaseUnread }): CommandResult {
	return lineOf({
		exitCode: 2,
		line: fillMessage({
			template: LOT_DESIGN_LINES.baseUnread,
			values: { unread: params.unread.text },
		}),
	})
}

export function isRecorded(line: DesignLine): line is DesignRecordedLine {
	return line.kind === 'recorded'
}

function hashOf(line: DesignRecordedLine): string {
	return line.hash
}

function lineOf(params: { exitCode: number; line: string }): CommandResult {
	return resultOf({ exitCode: params.exitCode, lines: [params.line] })
}
