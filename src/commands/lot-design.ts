/**
 * `dialecte lot design <id> [--from <file> | --from-plan | --approve --by <who> [--reason <text>] [--verdict <file>]... |
 * --waive --by <who> --reason <text>] [--json]` (DESIGN-GATE section 2): a lot's design recorded by its content's
 * sha256 (a copy kept in the lot folder), approved from the main checkout on a saved review that passes exactly that
 * content, or waived, for the need it was given against, and its standing printed. Each write refreshes `review.jsonl`.
 * It refuses nothing of the lot's other verbs.
 */
import { basename, dirname, resolve } from 'node:path'

import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { resultOf } from '../lib/command-result.ts'
import { lotGitDeclaredHighOf } from '../lib/design/base-declared.ts'
import { designFileContentOf, isDesignFileRefusal } from '../lib/design/design-file.ts'
import { designNextOf, designStatusJson, designStatusLine } from '../lib/design/design-line.ts'
import {
	appendDesignLine,
	designHashOf,
	readDesignLines,
	writeDesignCopy,
	writeReviewCopy,
} from '../lib/design/design-records.ts'
import { lotDesignStandingOf, lotPlanEntryOf } from '../lib/design/design-standing.ts'
import {
	DESIGN_LINE_SCHEMA,
	DESIGN_NEXT_PREFIX,
	DESIGN_SHOWN_HASH_LENGTH,
} from '../lib/design/design.constants.ts'
import { realPathOf } from '../lib/file-system.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { jsonOf } from '../lib/print/print.ts'
import { isOneLine } from '../lib/review-rounds/option-checks.ts'
import { refreshReviewRecord } from '../lib/review-rounds/review-record.ts'
import { readArguments } from '../lib/review-rounds/round-arguments.ts'
import { readIdentity } from '../lib/store/identity.ts'
import { lotRefusalExit } from '../lib/store/lot-exits.ts'
import { readCheckedLotState, registryOfLotFolder } from '../lib/store/lot-records.ts'
import { lotState } from '../lib/store/lot-state.ts'
import { requiredLotOf } from '../lib/store/resolve-lot.ts'
import { recordedByOf } from '../lib/store/signer-rules.ts'
import { LOT_JSON_SCHEMA } from '../lib/store/store.constants.ts'
import { APPROVABLE_STATES } from './lot-approve.constants.ts'
import {
	baseUnreadRefusalOf,
	blockingTemplateOf,
	byRefusal,
	designApprovalReadinessOf,
	fileRefusalLine,
	gitNeedOf,
	hintLines,
	isRecorded,
	reviewsOf,
} from './lot-design-approve-readiness.ts'
import {
	DESIGN_FILE_REFUSAL_LINES,
	DESIGN_FLAGS,
	DESIGN_REPEATABLE_OPTIONS,
	SYSTEM_TEMPORARY_ROOTS,
	DESIGN_VALUE_OPTIONS,
	LOT_DESIGN_LINES,
	REVIEW_NAME_SEPARATOR,
} from './lot-design.constants.ts'

import type {
	LotDesignJson,
	LotDesignVerdict,
} from '../factory/json-schema/generated/lot-design.schema.generated.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { DesignReviews, DesignStanding, VerdictStanding } from '../lib/design/design.types.ts'
import type {
	DesignFileRoots,
	DesignLotPlace,
	DesignApprovalReady,
	DesignRequest,
} from './lot-design.types.ts'

export function runLotDesign(params: {
	cwd: string
	argv: string[]
	now?: Date
	/** The shared temporary folders a design is refused in; default `SYSTEM_TEMPORARY_ROOTS`. */
	sharedTemporaryRoots?: readonly string[]
}): CommandResult {
	const asked = designAskOf({ argv: params.argv })
	if (asked === undefined) return usage()
	const { request, json } = asked
	const place = designLotPlaceOf({ cwd: params.cwd, id: asked.id, json })
	if ('exitCode' in place) return place
	const roots: DesignFileRoots = {
		cwd: params.cwd,
		sharedTemporaryRoots: params.sharedTemporaryRoots ?? SYSTEM_TEMPORARY_ROOTS,
	}
	if (request.kind === 'show') return showStanding({ place, roots, json })
	const notAtWork = designNotAtWorkOf({ place })
	if (notAtWork !== undefined) return notAtWork
	const at = (params.now ?? new Date()).toISOString()
	if (request.kind === 'record') return recordDesign({ place, roots, file: request.file, at })
	if (request.kind === 'approve') {
		const readiness = designApprovalReadinessOf({
			...request,
			place,
			roots,
			at,
			words: params.argv,
		})
		return 'refusal' in readiness
			? readiness.refusal
			: approveDesign({ place, roots, ready: readiness.ready })
	}
	const signed = { ...request, place, cwd: params.cwd, words: params.argv }
	const refusal = byRefusal({ ...signed, form: 'design.waive' })
	if (refusal !== undefined) return lineOf({ exitCode: 2, line: refusal })
	return waiveDesign({ place, roots, by: request.by, reason: request.reason, at })
}

/** The words `lot design` was given read as one lot id and the one request they make; undefined for a usage error. */
export function designAskOf(params: {
	argv: string[]
}): { id: string; request: DesignRequest; json: boolean } | undefined {
	const read = readArguments({
		argv: params.argv,
		valueOptions: DESIGN_VALUE_OPTIONS,
		repeatable: DESIGN_REPEATABLE_OPTIONS,
		flags: DESIGN_FLAGS,
	})
	if (typeof read === 'string' || read.words.length !== 1) return undefined
	const request = designRequestOf({
		values: read.values,
		flags: read.flags,
		verdicts: read.lists.get('verdict') ?? [],
	})
	return request === undefined
		? undefined
		: { id: read.words[0], request, json: read.flags.has('json') }
}

/** The refusal of a lot no longer at work (exit 1); undefined for a lot at work. */
export function designNotAtWorkOf(params: { place: DesignLotPlace }): CommandResult | undefined {
	const { place } = params
	return APPROVABLE_STATES.includes(place.state)
		? undefined
		: lineOf({
				exitCode: 1,
				line: fillMessage({
					template: LOT_DESIGN_LINES.notAtWork,
					values: { lot: place.lot, state: place.state },
				}),
			})
}

/** The one request the options make; undefined for none that fits (two at once, a missing or blank value). */
export function designRequestOf(params: {
	values: Map<string, string>
	flags: Set<string>
	verdicts: string[]
}): DesignRequest | undefined {
	const { values, flags, verdicts } = params
	const from = values.get('from')
	const by = values.get('by')
	const reason = values.get('reason')
	const asked = [
		from !== undefined,
		flags.has('from-plan'),
		flags.has('approve'),
		flags.has('waive'),
	]
	if (asked.filter(Boolean).length > 1) return undefined
	if (reason !== undefined && !isOneLine(reason)) return undefined
	if (verdicts.some(isBlank)) return undefined
	if (flags.has('approve'))
		return isOneLine(by)
			? { kind: 'approve', by, ...(reason !== undefined && { reason }), verdicts }
			: undefined
	if (verdicts.length > 0) return undefined
	if (flags.has('waive'))
		return isOneLine(by) && reason !== undefined ? { kind: 'waive', by, reason } : undefined
	if (by !== undefined || reason !== undefined) return undefined
	if (from !== undefined) return from.trim() === '' ? undefined : { kind: 'record', file: from }
	if (flags.has('from-plan')) return { kind: 'record', file: undefined }
	return { kind: 'show' }
}

/** The lot `id` names, with its state and repository; the refusal of an id naming none or a damaged lot. */
export function designLotPlaceOf(params: {
	cwd: string
	id: string
	json: boolean
}): DesignLotPlace | CommandResult {
	const required = requiredLotOf({ argument: params.id, cwd: params.cwd, mode: 'write' })
	if (!('lot' in required)) return lotRefusalExit({ lines: required.lines, json: params.json })
	const lotFolder = required.lot
	const checked = readCheckedLotState({ lotFolder, registry: registryOfLotFolder(lotFolder) })
	const identity = readIdentity({ lotFolder })
	if (checked === undefined || !('input' in checked) || identity === undefined)
		return lotRefusalExit({
			lines: [
				fillMessage({ template: LOT_DESIGN_LINES.damaged, values: { lot: basename(lotFolder) } }),
			],
			json: params.json,
		})
	return {
		lot: basename(lotFolder),
		lotFolder,
		state: lotState(checked.input).state,
		repository: identity.repository,
	}
}

/**
 * The standing's lines: the status line, the verdict lines while the design is not approved, then what to run next when
 * the lot cannot go on; or its JSON, the reviews' verdict in it.
 */
function showStanding(params: {
	place: DesignLotPlace
	roots: DesignFileRoots
	json: boolean
}): CommandResult {
	const standing = gitStandingOf(params.place)
	const reviews = shownReviewsOf({ place: params.place, standing, roots: params.roots })
	if (params.json) {
		const json: LotDesignJson = {
			schema: LOT_JSON_SCHEMA,
			design: designStatusJson(standing),
			verdict: reviews === undefined ? null : verdictJsonOf(reviews.standing),
		}
		return { exitCode: 0, output: jsonOf(json) }
	}
	const { note } = lotGitDeclaredHighOf({ lotFolder: params.place.lotFolder })
	return resultOf({
		exitCode: 0,
		lines: [
			...standingLines({ standing, lot: params.place.lot, reviews }),
			...(note === undefined ? [] : [note]),
		],
	})
}

/** The file (or, without one, the plan entry's spec) recorded: its line, its copy, the review record refreshed. */
function recordDesign(params: {
	place: DesignLotPlace
	roots: DesignFileRoots
	file: string | undefined
	at: string
}): CommandResult {
	const { place, roots } = params
	const source =
		params.file === undefined ? planSpecOf(place) : { file: resolve(roots.cwd, params.file) }
	if ('exitCode' in source) return source
	const content = designFileContentOf({ file: source.file, ...roots })
	if (isDesignFileRefusal(content))
		return lineOf({
			exitCode: 2,
			line: fileRefusalLine({ refusal: content, templates: DESIGN_FILE_REFUSAL_LINES }),
		})
	const hash = designHashOf(content.bytes)
	try {
		writeDesignCopy({ lotFolder: place.lotFolder, hash, text: content.text })
		appendDesignLine({
			lotFolder: place.lotFolder,
			line: {
				schema: DESIGN_LINE_SCHEMA,
				kind: 'recorded',
				at: params.at,
				file: content.file,
				hash,
				from: params.file === undefined ? 'plan' : 'file',
			},
		})
	} catch (error) {
		return failed(error)
	}
	return written({
		place,
		roots,
		line: fillMessage({
			template: LOT_DESIGN_LINES.recorded,
			values: { lot: place.lot, file: content.file, hash: hash.slice(0, DESIGN_SHOWN_HASH_LENGTH) },
		}),
	})
}

/** The plan entry's spec when no other `lot` or `fix` entry of its block names it; the refusal otherwise. */
function planSpecOf(place: DesignLotPlace): { file: string } | CommandResult {
	const held = lotPlanEntryOf({ lotFolder: place.lotFolder })
	const spec = held?.entry.spec
	if (held === undefined || spec === undefined)
		return lineOf({
			exitCode: 2,
			line: fillMessage({ template: LOT_DESIGN_LINES.noPlanSpec, values: { lot: place.lot } }),
		})
	if (held.sharing > 1)
		return lineOf({
			exitCode: 2,
			line: fillMessage({
				template: LOT_DESIGN_LINES.sharedSpec,
				values: { file: realPathOf(spec), count: String(held.sharing), lot: place.lot },
			}),
		})
	return { file: spec }
}

/** An approval's writes: the review copies, then the approved line, from what `designApprovalReadinessOf` read. */
function approveDesign(params: {
	place: DesignLotPlace
	roots: DesignFileRoots
	ready: DesignApprovalReady
}): CommandResult {
	const { place, roots } = params
	const { last, reviews, by, line } = params.ready
	try {
		for (const file of reviews.standing.ready)
			writeReviewCopy({ lotFolder: place.lotFolder, hash: file.hash, text: file.text })
		appendDesignLine({ lotFolder: place.lotFolder, line })
	} catch (error) {
		return failed(error)
	}
	return written({
		place,
		roots,
		line: fillMessage({
			template: LOT_DESIGN_LINES.approved,
			values: { lot: place.lot, by, hash: last.hash.slice(0, DESIGN_SHOWN_HASH_LENGTH) },
		}),
	})
}

/** The reviews a standing shows: those of the last recorded content, read from its folder, while it is not approved. */
function shownReviewsOf(params: {
	place: DesignLotPlace
	standing: DesignStanding
	roots: DesignFileRoots
}): DesignReviews | undefined {
	if (params.standing.state !== 'unapproved') return undefined
	const recordedLines = readDesignLines({ lotFolder: params.place.lotFolder }).filter(isRecorded)
	const last = recordedLines.at(-1)
	if (last === undefined) return undefined
	return reviewsOf({ last, recordedLines, named: [], roots: params.roots })
}

/** The verdict lines of a standing's reviews: READY in its files, missing with its hints, or each file blocking. */
function verdictLinesOf(params: { reviews: DesignReviews; standing: DesignStanding }): string[] {
	const { reviews } = params
	const file = params.standing.file ?? ''
	const hash = (params.standing.hash ?? '').slice(0, DESIGN_SHOWN_HASH_LENGTH)
	const folder = dirname(file)
	const verdicts = reviews.standing
	if (verdicts.state === 'ready')
		return [
			fillMessage({
				template: LOT_DESIGN_LINES.verdictReady,
				values: { names: verdicts.ready.map(nameOfReview).join(REVIEW_NAME_SEPARATOR) },
			}),
		]
	if (verdicts.state === 'blocked')
		return verdicts.blocking.map(function blockingLine(review) {
			return fillMessage({
				template: blockingTemplateOf({
					file: review,
					templates: {
						disagree: LOT_DESIGN_LINES.verdictDisagree,
						'open-fence': LOT_DESIGN_LINES.verdictOpenFence,
						other: LOT_DESIGN_LINES.verdictBlocking,
					},
				}),
				values: { verdict: review.read.verdict?.written ?? '', name: review.name },
			})
		})
	if (reviews.folder === 'gone')
		return [fillMessage({ template: LOT_DESIGN_LINES.verdictFolderGone, values: { folder } })]
	return [
		fillMessage({ template: LOT_DESIGN_LINES.verdictMissing, values: { folder, hash } }),
		...hintLines({ standing: verdicts, hash }),
	]
}

/** The reviews' verdict as `--json` gives it: the state and the files that decide it. */
function verdictJsonOf(standing: VerdictStanding): LotDesignVerdict {
	const files = standing.state === 'ready' ? standing.ready : standing.blocking
	return { state: standing.state, files: files.map(nameOfReview) }
}

function nameOfReview(review: { name: string }): string {
	return review.name
}

function isBlank(value: string): boolean {
	return value.trim() === ''
}

/**
 * A waiver of the current need; refused when the lot needs no design and has none recorded (D6), or when git cannot read
 * the base's `package.json` (never waived as needing none).
 */
function waiveDesign(params: {
	place: DesignLotPlace
	roots: DesignFileRoots
	by: string
	reason: string
	at: string
}): CommandResult {
	const { place } = params
	const need = gitNeedOf(place)
	if ('unread' in need) return baseUnreadRefusalOf(need)
	const recorded = readDesignLines({ lotFolder: place.lotFolder }).some(isRecorded)
	if (!need.required && !recorded)
		return lineOf({
			exitCode: 2,
			line: fillMessage({ template: LOT_DESIGN_LINES.notRequired, values: { lot: place.lot } }),
		})
	const by = recordedByOf({ by: params.by })
	try {
		appendDesignLine({
			lotFolder: place.lotFolder,
			line: {
				schema: DESIGN_LINE_SCHEMA,
				kind: 'waived',
				at: params.at,
				by,
				reason: params.reason,
				need: need.reasons,
			},
		})
	} catch (error) {
		return failed(error)
	}
	return written({
		place,
		roots: params.roots,
		line: fillMessage({ template: LOT_DESIGN_LINES.waived, values: { lot: place.lot, by } }),
	})
}

/** The lot's design standing, held to the shared areas the display fold reads: its base's through git, else the views'. */
function gitStandingOf(place: DesignLotPlace): DesignStanding {
	return lotDesignStandingOf({
		lotFolder: place.lotFolder,
		declaredHigh: lotGitDeclaredHighOf({ lotFolder: place.lotFolder }).globs,
	})
}

/** A write's answer: its line, the standing after it, and the review record's warning when it could not be written. */
function written(params: {
	place: DesignLotPlace
	roots: DesignFileRoots
	line: string
}): CommandResult {
	const { place } = params
	const warning = refreshReviewRecord({ folder: place.lotFolder })
	const standing = gitStandingOf(place)
	const reviews = shownReviewsOf({ place, standing, roots: params.roots })
	return resultOf({
		exitCode: 0,
		lines: [
			params.line,
			...standingLines({ standing, lot: place.lot, reviews }),
			...(warning === undefined ? [] : [warning]),
		],
	})
}

/** The status line, the verdict lines when reviews are shown, then the next line when the design does not let the lot go on. */
function standingLines(params: {
	standing: DesignStanding
	lot: string
	reviews: DesignReviews | undefined
}): string[] {
	const next = designNextOf(params)
	return [
		designStatusLine(params.standing),
		...(params.reviews === undefined
			? []
			: verdictLinesOf({ reviews: params.reviews, standing: params.standing })),
		...(next === undefined ? [] : [`${DESIGN_NEXT_PREFIX}${next}`]),
	]
}

function failed(error: unknown): CommandResult {
	return lineOf({
		exitCode: 1,
		line: fillMessage({
			template: LOT_DESIGN_LINES.failed,
			values: { reason: (error as Error).message },
		}),
	})
}

function usage(): CommandResult {
	return { exitCode: 2, output: renderLotUsage() }
}

function lineOf(params: { exitCode: number; line: string }): CommandResult {
	return resultOf({ exitCode: params.exitCode, lines: [params.line] })
}
