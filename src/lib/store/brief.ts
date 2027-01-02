import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'

import { linkIn } from '../change-request/public-body.ts'
import { FORECAST_HOLD_TEXTS } from '../coordination/forecast.constants.ts'
import { forecastLot } from '../coordination/forecast.ts'
import { errorTextOf } from '../error-reason.ts'
import { WORKTREE_ADD_STEP } from '../events/lot-report.constants.ts'
import { readEvents } from '../events/read-events.ts'
import { findBaseBranchRef } from '../gate/gate-base.ts'
import { branchExists, mainCheckoutAt, probeFileAtRef, readGit } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { unsettledOf } from '../landing/met-lots.ts'
import { recordedBaseOf } from '../landing/recorded-base.ts'
import { PACKAGE_MANIFEST_FILE } from '../package-json.constants.ts'
import { manifestRefusalOf, readManifest } from '../package-json.ts'
import { packageDeclarationAt } from '../tdd/package-declaration.ts'
import { wiringFaultsOf } from '../wiring/wiring-faults.ts'
import { wiringPathsOf } from '../wiring/wiring-reads.ts'
import { wiringTableOf } from '../wiring/wiring-sites.ts'
import { WIRING_START_FULL_TEXT } from '../wiring/wiring.constants.ts'
import { findWorkspace } from '../workspace.ts'
import {
	coversEntry,
	isInsideEntry,
	literalPartOf,
	lotOverlapsOf,
	normaliseScopeEntry,
	scopeFaultOf,
} from './brief-scope.ts'
import { sectionsOf } from './brief-sections.ts'
import {
	BEHAVIOUR_ARROW,
	BEHAVIOURS_MAX,
	BEHAVIOURS_MIN,
	BRIEF_EFFORTS,
	BRIEF_HASH_ALGORITHM,
	BRIEF_KEYS,
	BRIEF_SCHEMA,
	COMMIT_HEADLINE_DETAIL,
	COMMIT_HEADLINE_MAX_LENGTH,
	CURRENT_SEGMENT,
	FEATURE_MAX_LENGTH,
	FEATURE_PATTERN,
	GOAL_MAX_LENGTH,
	HEADING_LINE_PATTERN,
	ISSUE_DETAIL,
	KEEP_FIELD,
	LINE_BREAK_PATTERN,
	LINK_LABEL,
	PARENT_SEGMENT,
	PLAN_LINE_SEPARATOR,
	REFUSED_BRANCH_NAMES,
	SCOPE_SEPARATOR,
	SECTIONS_FIELD,
	SUMMARY_MAX_LENGTH,
	SUMMARY_PATH_DETAIL,
	PUBLIC_TEXT_DETAIL,
	OVERLAP_HOLD_NOTE,
	PUBLIC_TEXT_UNCHECKED_DETAIL,
	START_WINDOW_MS,
	STEP_END_KIND,
	WHOLE_BRIEF_FIELD,
	BRIEF_LANDING_REFUSAL,
} from './brief.constants.ts'
import { readIdentity } from './identity.ts'
import { KEEP_REASON_LIMIT } from './keep-decisions.constants.ts'
import { isAcceptableOverlap } from './lot-overlaps.ts'
import {
	overlapLotLabelOf,
	overlapMetText,
	overlappingOpenLots,
	readLotStateInput,
} from './lot-records.ts'
import { findPlanEntry } from './plan-entry.ts'
import { PLAN_ENTRY_ID_LABEL } from './public-text.constants.ts'
import {
	holdsPathOrLink,
	holdsPlanEntryId,
	lotPlanEntryIds,
	publicTextLabel,
	referenceLabelIn,
} from './public-text.ts'
import { resolveStackParent } from './stack-parent.ts'
import { listLotNames, locateStore } from './store-folder.ts'
import { SIMULATED_FINDING_RULES, STORE_FILES } from './store.constants.ts'
import { readTransitions } from './transitions.ts'

/** The brief of a lot: the field checks (pure), and the whole check against the repository, the plan and the store. */
import type {
	LotStatusRefusalRule,
	LotStatusRefusal,
} from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { MetLotsSettled } from '../landing/met-lots.types.ts'
import type { WiringBriefFault } from '../wiring/wiring.types.ts'
import type {
	BriefEffort,
	BriefFieldsResult,
	BriefLot,
	BriefRules,
	BriefSection,
	BriefStep,
	CheckBriefResult,
	CheckedBrief,
	ParsedBrief,
	SettleMet,
} from './brief.types.ts'
import type { StackParent } from './stack.types.ts'
import type { LotIdentity, LotOverlap, StoreLocation, SynchronousPause } from './store.types.ts'

/**
 * The checks that need no file system and no git: `shape`, `scope`, `behaviour`, `lots-outside-scope`,
 * `scope-not-covered`. Every refusal is returned, not the first. `start` rules run every check; `rewrite` rules (a
 * brief changed after the start) skip the scope coverage pair, which belongs to the start.
 */
export function checkBriefFields(params: { value: unknown; rules: BriefRules }): BriefFieldsResult {
	const { value, rules } = params
	if (!isRecord(value))
		return {
			refused: [
				refusalOf({
					field: WHOLE_BRIEF_FIELD,
					rule: 'shape',
					detail: 'the brief is no JSON object',
				}),
			],
			brief: undefined,
		}
	const scope = scopeEntriesOf(value.scope)
	const lots = lotsOf(value.lots)
	const sections = sectionsOf({ value: value.sections })
	const refused = [
		...unknownKeyFaults(value),
		...schemaFaults(value.schema),
		...featureFaults(value.feature),
		...['repository', 'branch', 'base', 'plan'].flatMap((field) =>
			textFaults({ field, value: value[field] }),
		),
		...textFaults({ field: 'goal', value: value.goal, oneLine: true, maxLength: GOAL_MAX_LENGTH }),
		...effortFaults(value.effort),
		...summaryFaults(value.summary),
		...issueFaults(value.issue),
		...keepFaults(value.keep),
		...sections.refused,
		...stepFaults(value.steps),
		...scope.refused,
		...lots.refused,
		...headlineFaults(lots.lots),
		...(rules === 'rewrite' ? [] : lotScopeFaults({ scope: scope.entries, lots: lots.lots })),
		...lotsOverlapFaults(lots.lots),
	]
	const [firstRefusal, ...otherRefusals] = refused
	if (firstRefusal !== undefined)
		return { refused: [firstRefusal, ...otherRefusals], brief: undefined }
	return {
		refused: [],
		brief: {
			schema: BRIEF_SCHEMA,
			feature: value.feature as string,
			repository: value.repository as string,
			branch: value.branch as string,
			base: value.base as string,
			goal: value.goal as string,
			plan: value.plan as string,
			scope: scope.entries ?? [],
			steps: value.steps as BriefStep[],
			lots: lots.lots ?? [],
			effort: value.effort as BriefEffort | undefined,
			...(value.summary !== undefined && { summary: value.summary as string }),
			...(value.issue !== undefined && { issue: value.issue as number }),
			...(value.keep !== undefined && { keep: value.keep as string }),
			...(sections.sections !== undefined && { sections: sections.sections }),
		},
	}
}

/**
 * Reads the brief file and runs every check (33S section 5): the fields, the repository (its main checkout), the
 * branch, the base, the plan and its headings, the overlap with the open real lots of the repository's store.
 * Creates nothing. A check a shape fault makes impossible is skipped, every other runs. For a simulated start the
 * overlap and branch findings are returned in `wouldRefuse` and refuse nothing (33S section 5).
 */
export function checkBrief(params: {
	briefPath: string
	cwd?: string
	/** Injected instead of probed (D11). */
	caseInsensitive?: boolean
	/** A simulated start: the overlap and branch findings go to `wouldRefuse`. */
	simulated?: boolean
	/** `--overlap-ok`: an overlap that names its paths is accepted (`acceptedOverlaps`), never a refusal. */
	overlapOk?: boolean
	/** `--on <lot>` (33CI CI4): the parent lot the brief's lot starts on; its scope is the lot's base, never an overlap. */
	stackOn?: string
	/** What waits before the one re-read of a lot only `abandoned.json` marks canceled; blocks the thread by default. */
	pause?: SynchronousPause
	/** The start's clock: a met lot still starting is judged by it (`isStillStarting`); now by default. */
	now?: Date
	/** Settles the open lots the scope meets: what landed holds nothing (`settleMetLots`); none: nothing settled. */
	settleMet?: SettleMet
}): CheckBriefResult {
	const briefPath = resolve(params.cwd ?? process.cwd(), params.briefPath)
	const briefFolder = dirname(briefPath)
	const read = readBriefFile(briefPath)
	if (read.refusal) return { refused: [read.refusal], checked: undefined }
	const { value, text, bytes } = read
	const fields = checkBriefFields({ value, rules: 'start' })
	if (!isRecord(value)) return { refused: fields.refused, checked: undefined }
	const repository = resolveRepository({ value: value.repository, briefFolder })
	const location = repository.main ? locateStore({ from: repository.main }) : undefined
	const branch = branchFaults({
		value: value.branch,
		repository: repository.main,
		location,
		briefFolder,
	})
	const base = resolveBase({ value: value.base, repository: repository.main })
	const plan = readPlan({ value: value.plan, briefFolder })
	const caseInsensitive =
		params.caseInsensitive ??
		(repository.main !== undefined && probeCaseInsensitive({ path: repository.main }))
	const parent = stackParentOf({ argument: params.stackOn, repository: repository.main })
	if (parent !== undefined && 'refusal' in parent)
		return { refused: [], checked: undefined, stackRefusal: parent.refusal }
	const overlaps = overlapFaults({
		...params,
		brief: value,
		location,
		caseInsensitive,
		parent: parent?.name,
	})
	const wiring = wiringFaults({ plan, fields, value, repository, base })
	const landing = landingBranchOf({ repository: repository.main, parent })
	const faults = [
		...fields.refused,
		...repository.refused,
		...branch,
		...base.refused,
		...landing.refused,
		...plan.refused,
		...specHeadingFaults({ steps: value.steps, planText: plan.text }),
		...wiring.refused,
		...publicTextFaults({ fields, repository: repository.main, value, briefFolder }),
		...overlaps.refused,
	]
	const findings = params.simulated
		? faults.filter((fault) => SIMULATED_FINDING_RULES.includes(fault.rule))
		: []
	const refused = faults.filter((fault) => !findings.includes(fault))
	const { brief } = fields
	const settle = overlaps.settle === undefined ? {} : { settle: overlaps.settle }
	if (
		refused.length > 0 ||
		!brief ||
		!repository.main ||
		!base.commit ||
		!landing.branch ||
		plan.text === undefined ||
		plan.bytes === undefined
	)
		return {
			refused,
			checked: undefined,
			...settle,
			...(wiring.manifestRead !== undefined && { baseManifestRead: wiring.manifestRead }),
		}
	return {
		...settle,
		refused,
		checked: checkedOf({
			brief,
			repository: repository.main,
			commit: base.commit,
			landsOn: landing.branch,
			plan: { text: plan.text, bytes: plan.bytes },
			briefFile: { text, bytes },
			caseInsensitive,
			findings,
			acceptedOverlaps: overlaps.accepted,
			clearedOverlaps: overlaps.cleared,
			briefFolder,
			stackParent: parent,
		}),
	}
}

/** The checked brief of a start no check refused: the parsed fields, the resolved repository, base and plan. */
function checkedOf(params: {
	brief: ParsedBrief
	repository: string
	commit: string
	/** The branch the lot lands on. */
	landsOn: string
	plan: { text: string; bytes: Buffer }
	briefFile: { text: string; bytes: Buffer }
	caseInsensitive: boolean
	findings: LotStatusRefusal[]
	acceptedOverlaps: LotOverlap[]
	clearedOverlaps: LotOverlap[]
	/** The brief's folder: its plan is found from there. */
	briefFolder: string
	/** `--on <lot>`: the open lot the brief's lot starts on. */
	stackParent: StackParent | undefined
}): CheckedBrief {
	const { brief, plan, briefFile } = params
	const planEntry = findPlanEntry({
		planPath: resolve(params.briefFolder, brief.plan),
		branch: brief.branch,
	})
	return {
		repository: params.repository,
		base: { ref: brief.base, commit: params.commit, branch: params.landsOn },
		branch: brief.branch,
		feature: brief.feature,
		goal: brief.goal,
		plan: { text: plan.text, bytes: plan.bytes, hash: hashOf(plan.bytes) },
		briefText: briefFile.text,
		briefBytes: briefFile.bytes,
		briefHash: hashOf(briefFile.bytes),
		scope: brief.scope,
		steps: brief.steps,
		lots: brief.lots,
		effort: brief.effort,
		...(brief.summary !== undefined && { summary: brief.summary }),
		...(brief.issue !== undefined && { issue: brief.issue }),
		...(brief.keep !== undefined && { keep: brief.keep }),
		caseInsensitive: params.caseInsensitive,
		wouldRefuse: params.findings,
		acceptedOverlaps: params.acceptedOverlaps,
		clearedOverlaps: params.clearedOverlaps,
		...(planEntry !== undefined && { planEntry }),
		...(params.stackParent !== undefined && { stackParent: params.stackParent }),
	}
}

/**
 * Whether the volume of `path` is case-insensitive: `stat` of the path with its last segment's case swapped finds
 * the same inode and device (D11).
 */
export function probeCaseInsensitive(params: { path: string }): boolean {
	const swapped = join(dirname(params.path), swapCase(basename(params.path)))
	if (swapped === params.path) return false
	try {
		const [original, other] = [statSync(params.path), statSync(swapped)]
		return original.ino === other.ino && original.dev === other.dev
	} catch {
		return false
	}
}

function refusalOf(params: {
	field: string
	rule: LotStatusRefusalRule
	detail: string
}): LotStatusRefusal {
	return { field: params.field, rule: params.rule, detail: params.detail }
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonEmptyArray(value: unknown): value is unknown[] {
	return Array.isArray(value) && value.length > 0
}

function isOneLineText(value: unknown): value is string {
	return typeof value === 'string' && value.trim() !== '' && !LINE_BREAK_PATTERN.test(value)
}

function unknownKeyFaults(value: Record<string, unknown>): LotStatusRefusal[] {
	return Object.keys(value)
		.filter((key) => !BRIEF_KEYS.includes(key))
		.map((key) =>
			refusalOf({ field: key, rule: 'shape', detail: `${key} is not a key of a brief` }),
		)
}

function schemaFaults(value: unknown): LotStatusRefusal[] {
	if (value === BRIEF_SCHEMA) return []
	return [refusalOf({ field: 'schema', rule: 'shape', detail: `schema must be ${BRIEF_SCHEMA}` })]
}

function featureFaults(value: unknown): LotStatusRefusal[] {
	if (
		typeof value === 'string' &&
		FEATURE_PATTERN.test(value) &&
		value.length <= FEATURE_MAX_LENGTH
	)
		return []
	return [
		refusalOf({
			field: 'feature',
			rule: 'shape',
			detail: `feature must be lower-case letters, digits and dashes, not starting with a dash, at most ${FEATURE_MAX_LENGTH}`,
		}),
	]
}

/** A required text field: a non-empty string; one line and at most `maxLength` when asked. */
function textFaults(params: {
	field: string
	value: unknown
	oneLine?: boolean
	maxLength?: number
}): LotStatusRefusal[] {
	const { field, value } = params
	if (typeof value !== 'string' || value === '')
		return [refusalOf({ field, rule: 'shape', detail: `${field} must be a non-empty string` })]
	if (params.oneLine && LINE_BREAK_PATTERN.test(value))
		return [refusalOf({ field, rule: 'shape', detail: `${field} must be one line` })]
	if (params.maxLength !== undefined && value.length > params.maxLength)
		return [
			refusalOf({
				field,
				rule: 'shape',
				detail: `${field} must be at most ${params.maxLength} characters`,
			}),
		]
	return []
}

/** The faults of an optional summary: one line of at most `SUMMARY_MAX_LENGTH` characters, no path or link. */
function summaryFaults(value: unknown): LotStatusRefusal[] {
	if (value === undefined) return []
	const shape = textFaults({
		field: 'summary',
		value,
		oneLine: true,
		maxLength: SUMMARY_MAX_LENGTH,
	})
	if (shape.length > 0) return shape
	if (!holdsPathOrLink(value as string)) return []
	return [refusalOf({ field: 'summary', rule: 'public-text', detail: SUMMARY_PATH_DETAIL })]
}

/**
 * The faults of an optional keep (KEEP 3.4): one line of at most `KEEP_REASON_LIMIT` characters; its words are checked
 * by the start, which knows the repository.
 */
function keepFaults(value: unknown): LotStatusRefusal[] {
	if (value === undefined) return []
	return textFaults({ field: KEEP_FIELD, value, oneLine: true, maxLength: KEEP_REASON_LIMIT })
}

/** The fault of an optional issue that is not a positive integer. */
function issueFaults(value: unknown): LotStatusRefusal[] {
	if (value === undefined || (Number.isSafeInteger(value) && (value as number) > 0)) return []
	return [refusalOf({ field: 'issue', rule: 'shape', detail: ISSUE_DETAIL })]
}

/**
 * The faults of the brief's public text at the start (`briefTextFaults`) over the plans that hold the lot
 * (`lotPlanEntryIds`); none without a parsed brief or a repository.
 */
function publicTextFaults(params: {
	fields: BriefFieldsResult
	repository: string | undefined
	value: Record<string, unknown>
	briefFolder: string
}): LotStatusRefusal[] {
	const { repository, value } = params
	const brief = params.fields.brief
	if (brief === undefined || repository === undefined) return []
	return briefTextFaults({
		brief,
		root: repository,
		ids: lotPlanEntryIds({
			planPath:
				typeof value.plan === 'string' ? resolve(params.briefFolder, value.plan) : undefined,
			branch: typeof value.branch === 'string' ? value.branch : undefined,
		}),
	})
}

/**
 * The faults of every public text of a brief - its summary, each step's title and behaviours, each lot's commit
 * title, all of which a change request shows: one refusal per field holding what a public text never holds (`publicTextLabel`; a summary's path
 * is its own field check), naming the label, never the text. When the lists cannot be read, one refusal says so.
 *
 * @intent keep a brief's public text free of references, private words and paths
 * @internal
 */
export function briefTextFaults(params: {
	brief: Pick<ParsedBrief, 'summary' | 'steps' | 'sections' | 'lots'>
	root: string
	ids: ReadonlySet<string>
}): LotStatusRefusal[] {
	const { brief } = params
	const sections = sectionPiecesOf(brief.sections)
	const texts = [
		...(brief.summary === undefined
			? []
			: [{ field: 'summary', text: brief.summary, path: false }]),
		...brief.steps.flatMap(function stepTexts(step, index) {
			return [
				{ field: `steps[${index}].title`, text: step.title, path: true },
				...step.behaviours.map((text, behaviour) => ({
					field: `steps[${index}].behaviours[${behaviour}]`,
					text,
					path: true,
				})),
			]
		}),
		...sections,
		...brief.lots.map((lot, index) => ({
			field: `lots[${index}].message`,
			text: lot.message,
			path: true,
		})),
	]
	try {
		return texts.flatMap(function faultOf(piece: {
			field: string
			text: string
			path: boolean
			link?: boolean
		}) {
			const { field, text, path } = piece
			const label = path
				? publicTextLabel({ text, root: params.root, ids: params.ids })
				: (referenceLabelIn({ text, root: params.root }) ??
					(holdsPlanEntryId({ text, ids: params.ids }) ? PLAN_ENTRY_ID_LABEL : undefined) ??
					(piece.link === true && linkIn(text) !== undefined ? LINK_LABEL : undefined))
			return label === undefined
				? []
				: [
						refusalOf({
							field,
							rule: 'public-text',
							detail: fillMessage({ template: PUBLIC_TEXT_DETAIL, values: { field, label } }),
						}),
					]
		})
	} catch (error) {
		return [
			refusalOf({
				field: texts[0]?.field ?? 'summary',
				rule: 'public-text',
				detail: fillMessage({
					template: PUBLIC_TEXT_UNCHECKED_DETAIL,
					values: { field: texts[0]?.field ?? 'summary', reason: errorTextOf(error) },
				}),
			}),
		]
	}
}

function effortFaults(value: unknown): LotStatusRefusal[] {
	if (value === undefined || BRIEF_EFFORTS.includes(value as BriefEffort)) return []
	return [
		refusalOf({
			field: 'effort',
			rule: 'shape',
			detail: `effort must be one of ${BRIEF_EFFORTS.join(', ')}`,
		}),
	]
}

function stepFaults(value: unknown): LotStatusRefusal[] {
	if (!isNonEmptyArray(value))
		return [refusalOf({ field: 'steps', rule: 'shape', detail: 'steps must be a non-empty array' })]
	return value.flatMap(function faultsOfStep(step, index): LotStatusRefusal[] {
		const field = `steps[${index}]`
		if (!isRecord(step))
			return [refusalOf({ field, rule: 'shape', detail: `${field} must be an object` })]
		if (!isOneLineText(step.title) || typeof step.spec !== 'string' || step.spec === '')
			return [
				refusalOf({
					field,
					rule: 'shape',
					detail: `${field} must hold a one-line title and a spec heading`,
				}),
			]
		return behaviourFaults({ field: `${field}.behaviours`, value: step.behaviours })
	})
}

function behaviourFaults(params: { field: string; value: unknown }): LotStatusRefusal[] {
	const { field, value } = params
	if (!Array.isArray(value) || value.some((behaviour) => typeof behaviour !== 'string'))
		return [refusalOf({ field, rule: 'shape', detail: `${field} must be an array of strings` })]
	if (value.length < BEHAVIOURS_MIN || value.length > BEHAVIOURS_MAX)
		return [
			refusalOf({
				field,
				rule: 'behaviour',
				detail: `a step holds ${BEHAVIOURS_MIN} to ${BEHAVIOURS_MAX} behaviours, not ${value.length}`,
			}),
		]
	return (value as string[]).flatMap(
		function faultOfBehaviour(behaviour, index): LotStatusRefusal[] {
			const sides = behaviour.split(BEHAVIOUR_ARROW)
			if (sides.length === 2 && sides.every((side) => side.trim() !== '')) return []
			return [
				refusalOf({
					field: `${field}[${index}]`,
					rule: 'behaviour',
					detail: `"${behaviour}" must hold exactly one "${BEHAVIOUR_ARROW.trim()}" with text on both sides`,
				}),
			]
		},
	)
}

/**
 * The scope's shape and its entries' faults; `entries` (normalised, the refused ones left out) only when the shape
 * holds, so the lot checks never run on a broken scope.
 */
function scopeEntriesOf(value: unknown): {
	refused: LotStatusRefusal[]
	entries: string[] | undefined
} {
	if (!isNonEmptyArray(value) || value.some((entry) => typeof entry !== 'string'))
		return {
			refused: [
				refusalOf({
					field: 'scope',
					rule: 'shape',
					detail: 'scope must be a non-empty array of paths or globs',
				}),
			],
			entries: undefined,
		}
	const refused: LotStatusRefusal[] = []
	const entries: string[] = []
	for (const [index, entry] of (value as string[]).entries()) {
		const fault = scopeFaultOf({ entry })
		if (fault) refused.push(refusalOf({ field: `scope[${index}]`, rule: 'scope', detail: fault }))
		else entries.push(normaliseScopeEntry(entry))
	}
	return { refused, entries }
}

/**
 * The commit lots of a brief's `lots` value: their shape checked, `lots` (paths normalised) only when it holds. The one
 * reader of a brief's lots, for `lot start` and for the verbs that read a stored brief.
 */
export function lotsOf(value: unknown): {
	refused: LotStatusRefusal[]
	lots: BriefLot[] | undefined
} {
	if (!isNonEmptyArray(value))
		return {
			refused: [
				refusalOf({ field: 'lots', rule: 'shape', detail: 'lots must be a non-empty array' }),
			],
			lots: undefined,
		}
	const refused = value.flatMap(function faultsOfLot(lot, index): LotStatusRefusal[] {
		const field = `lots[${index}]`
		if (!isRecord(lot) || !isOneLineText(lot.message))
			return [
				refusalOf({
					field,
					rule: 'shape',
					detail: `${field} must be an object with a one-line message`,
				}),
			]
		if (!isNonEmptyArray(lot.paths) || lot.paths.some((path) => typeof path !== 'string'))
			return [
				refusalOf({
					field: `${field}.paths`,
					rule: 'shape',
					detail: `${field}.paths must be a non-empty array of paths`,
				}),
			]
		return (lot.paths as string[])
			.filter((path) => literalPartOf(path) !== path)
			.map((path) =>
				refusalOf({
					field: `${field}.paths`,
					rule: 'shape',
					detail: `${path} holds a glob: a lot's paths are literal`,
				}),
			)
	})
	if (refused.length > 0) return { refused, lots: undefined }
	return {
		refused,
		lots: (value as BriefLot[]).map((lot) => ({
			paths: lot.paths.map(normaliseScopeEntry),
			message: lot.message,
		})),
	}
}

/** One refusal per lot message over the commit headline limit, counted in characters; only on lots that read. */
function headlineFaults(lots: BriefLot[] | undefined): LotStatusRefusal[] {
	return (lots ?? []).flatMap(function headlineFaultOf(lot, index): LotStatusRefusal[] {
		const length = lot.message.length
		if (length <= COMMIT_HEADLINE_MAX_LENGTH) return []
		const field = `lots[${index}].message`
		return [
			refusalOf({
				field,
				rule: 'shape',
				detail: fillMessage({
					template: COMMIT_HEADLINE_DETAIL,
					values: { field, length: String(length), max: String(COMMIT_HEADLINE_MAX_LENGTH) },
				}),
			}),
		]
	})
}

/** Each lot path inside a scope entry, every scope entry covered by a lot path. */
function lotScopeFaults(params: {
	scope: string[] | undefined
	lots: BriefLot[] | undefined
}): LotStatusRefusal[] {
	const { scope, lots } = params
	if (!scope || !lots) return []
	const outside = lots.flatMap((lot, index) =>
		lot.paths
			.filter(
				(path) =>
					scopeFaultOf({ entry: path }) !== undefined ||
					!scope.some((entry) => isInsideEntry({ path, entry })),
			)
			.map((path) =>
				refusalOf({
					field: `lots[${index}].paths`,
					rule: 'lots-outside-scope',
					detail: `${path} is inside no scope entry`,
				}),
			),
	)
	const paths = lots.flatMap((lot) => lot.paths)
	const uncovered = scope
		.filter((entry) => !paths.some((path) => coversEntry({ path, entry })))
		.map((entry) =>
			refusalOf({
				field: 'scope',
				rule: 'scope-not-covered',
				detail: `no lot path covers the scope entry ${entry}`,
			}),
		)
	return [...outside, ...uncovered]
}

/**
 * A path of the commit list belongs to one entry: the first later entry holding a path inside (or holding) a path of
 * an earlier entry is refused, naming the path and both entries (a folder entry holds the files below it).
 */
function lotsOverlapFaults(lots: BriefLot[] | undefined): LotStatusRefusal[] {
	if (!lots) return []
	return lotOverlapsOf(lots).map((overlap) =>
		refusalOf({
			field: `lots[${overlap.later}].paths`,
			rule: 'lots-overlap',
			detail: `${overlap.shared} is in lots[${overlap.earlier}] and lots[${overlap.later}]: a path belongs to one commit`,
		}),
	)
}

/** The brief file parsed, or the `shape` refusal of a file that cannot be read or does not parse. */
function readBriefFile(
	path: string,
):
	| { value: unknown; text: string; bytes: Buffer; refusal?: undefined }
	| { refusal: LotStatusRefusal } {
	let bytes: Buffer
	try {
		bytes = readFileSync(path)
	} catch (error) {
		return {
			refusal: refusalOf({
				field: WHOLE_BRIEF_FIELD,
				rule: 'shape',
				detail: `${path} cannot be read: ${(error as Error).message}`,
			}),
		}
	}
	const text = bytes.toString('utf8')
	try {
		return { value: JSON.parse(text) as unknown, text, bytes }
	} catch (error) {
		return {
			refusal: refusalOf({
				field: WHOLE_BRIEF_FIELD,
				rule: 'shape',
				detail: `${path} is not JSON: ${(error as Error).message}`,
			}),
		}
	}
}

/**
 * The main checkout (real path) the brief's repository names: a path form (absolute, or starting with `.`/`..`)
 * against the brief file's folder; else a name in the workspace of the brief folder, or beside the brief folder's
 * repository when there is no workspace (D10). Skipped (nothing refused here) when the field has no text.
 */
function resolveRepository(params: { value: unknown; briefFolder: string }): {
	refused: LotStatusRefusal[]
	main: string | undefined
} {
	const { value, briefFolder } = params
	if (typeof value !== 'string' || value === '') return { refused: [], main: undefined }
	const { candidate, main } = repositoryCheckoutOf({ value, briefFolder })
	if (main) return { refused: [], main }
	return {
		refused: [
			refusalOf({
				field: 'repository',
				rule: 'repository',
				detail: `${value} is not a git repository${candidate ? ` (${candidate})` : ''}`,
			}),
		],
		main: undefined,
	}
}

/** The folder a brief's repository text names, against the brief's folder, and the real path of its main checkout. */
function repositoryCheckoutOf(params: { value: string; briefFolder: string }): {
	candidate: string | undefined
	main: string | undefined
} {
	const { value, briefFolder } = params
	const candidate = isPathForm(value)
		? resolve(briefFolder, value)
		: namedRepositoryOf({ name: value, briefFolder })
	const main =
		candidate === undefined ? undefined : mainCheckoutAt({ folder: candidate, topLevelOnly: true })
	return { candidate, main }
}

/** Absolute, or `.`, `..` or starting with `./` or `../`: a path, not a name. */
function isPathForm(value: string): boolean {
	const first = value.split(SCOPE_SEPARATOR)[0]
	return isAbsolute(value) || first === CURRENT_SEGMENT || first === PARENT_SEGMENT
}

/** `<workspace>/<name>`, or without a workspace the name beside the brief folder's repository. */
function namedRepositoryOf(params: { name: string; briefFolder: string }): string | undefined {
	const workspace = findWorkspace(params.briefFolder)
	if (workspace) return join(workspace, params.name)
	const host = mainCheckoutAt({ folder: params.briefFolder, topLevelOnly: false })
	return host ? join(dirname(host), params.name) : undefined
}

/** The branch well formed, and absent as a ref of the repository (the real lots naming it named). */
function branchFaults(params: {
	value: unknown
	repository: string | undefined
	location: StoreLocation | undefined
	briefFolder: string
}): LotStatusRefusal[] {
	const { value, repository } = params
	if (typeof value !== 'string' || value === '') return []
	if (!isBranchName({ name: value, root: repository ?? params.briefFolder }))
		return [
			refusalOf({
				field: 'branch',
				rule: 'branch-name',
				detail: `${value} is not a valid branch name`,
			}),
		]
	if (!repository || !branchExists({ root: repository, branch: value })) return []
	const holders = realLotIdentities(params.location)
		.filter((identity) => identity.branch === value)
		.map((identity) => identity.name)
	return [
		refusalOf({
			field: 'branch',
			rule: 'branch-exists',
			detail: `the branch ${value} exists${holders.length > 0 ? `; the lot ${holders.join(', ')} holds it` : ''}`,
		}),
	]
}

function isBranchName(params: { name: string; root: string }): boolean {
	if (REFUSED_BRANCH_NAMES.includes(params.name)) return false
	try {
		readGit({ root: params.root, args: ['check-ref-format', '--branch', params.name] })
		return true
	} catch {
		return false
	}
}

/** The base's commit; skipped when the repository or the base is unknown. */
function resolveBase(params: { value: unknown; repository: string | undefined }): {
	refused: LotStatusRefusal[]
	commit: string | undefined
} {
	const { value, repository } = params
	if (typeof value !== 'string' || value === '' || !repository)
		return { refused: [], commit: undefined }
	try {
		const commit = readGit({
			root: repository,
			args: ['rev-parse', '--verify', '--quiet', '--end-of-options', `${value}^{commit}`],
		}).trim()
		return { refused: [], commit }
	} catch {
		return {
			refused: [
				refusalOf({ field: 'base', rule: 'base', detail: `${value} resolves to no commit` }),
			],
			commit: undefined,
		}
	}
}

/** The base branch of the repository at `root`, or why none is found, an unreadable package.json among the reasons. */
function repositoryBaseOf(root: string): { branch: string } | { refusal: string } {
	const read = readManifest({ root })
	return 'unread' in read
		? { refusal: manifestRefusalOf({ unread: read.unread }) }
		: findBaseBranchRef({ root, packageJson: read.manifest })
}

/**
 * The branch the lot will land on, found in the main checkout before the lot has anything to weigh on it; a stacked
 * lot's is its parent's recorded one, never searched anew.
 */
function landingBranchOf(params: {
	repository: string | undefined
	parent: StackParent | undefined
}): { refused: LotStatusRefusal[]; branch: string | undefined } {
	const { repository, parent } = params
	if (repository === undefined) return { refused: [], branch: undefined }
	const found = parent
		? recordedBaseOf({ lotFolder: parent.lotFolder })
		: repositoryBaseOf(repository)
	if ('branch' in found) return { refused: [], branch: found.branch }
	const detail = fillMessage({
		template: BRIEF_LANDING_REFUSAL,
		values: { reason: found.refusal },
	})
	return { refused: [refusalOf({ field: 'base', rule: 'base', detail })], branch: undefined }
}

/** The plan file read (path against the brief file's folder); skipped when the field has no text. */
function readPlan(params: { value: unknown; briefFolder: string }): {
	refused: LotStatusRefusal[]
	text: string | undefined
	bytes: Buffer | undefined
} {
	const { value } = params
	if (typeof value !== 'string' || value === '')
		return { refused: [], text: undefined, bytes: undefined }
	const path = resolve(params.briefFolder, value)
	try {
		const bytes = readFileSync(path)
		return { refused: [], text: bytes.toString('utf8'), bytes }
	} catch (error) {
		return {
			refused: [
				refusalOf({
					field: 'plan',
					rule: 'plan',
					detail: `${path} cannot be read: ${(error as Error).message}`,
				}),
			],
			text: undefined,
			bytes: undefined,
		}
	}
}

/** Each step's `spec` a heading line of the plan, exactly; skipped without a plan. */
function specHeadingFaults(params: {
	steps: unknown
	planText: string | undefined
}): LotStatusRefusal[] {
	const { steps, planText } = params
	if (planText === undefined || !Array.isArray(steps)) return []
	const headings = new Set(
		planText.split(PLAN_LINE_SEPARATOR).filter((line) => HEADING_LINE_PATTERN.test(line)),
	)
	return steps.flatMap(function faultOfStep(step, index): LotStatusRefusal[] {
		if (!isRecord(step) || typeof step.spec !== 'string' || headings.has(step.spec)) return []
		return [
			refusalOf({
				field: `steps[${index}].spec`,
				rule: 'spec-heading',
				detail: `"${step.spec}" is no heading line of the plan`,
			}),
		]
	})
}

/**
 * The plan's wiring sites table (WIR-1 D1, D2): one `wiring` refusal per fault of its form; a table without fault is
 * judged against the brief (the rows it takes, the `none` row). Skipped while the plan, the brief, the repository or
 * the base is unknown.
 */
function wiringFaults(params: {
	plan: { text: string | undefined }
	fields: BriefFieldsResult
	/** The brief as written: its scope keeps a folder's trailing `/`, which the parsed scope drops. */
	value: Record<string, unknown>
	repository: { main: string | undefined }
	base: { commit: string | undefined }
}): { refused: LotStatusRefusal[]; manifestRead?: string } {
	const { brief } = params.fields
	const planText = params.plan.text
	const root = params.repository.main
	const commit = params.base.commit
	const scope = Array.isArray(params.value.scope) ? (params.value.scope as string[]) : []
	if (planText === undefined) return { refused: [] }
	const table = wiringTableOf({ text: planText })
	if (table.faults.length === 0 && brief && root && commit) {
		const unread = unreadDeclarationRefusals({ root, commit })
		if (unread.length > 0) {
			// always refused here; the start alone may word it as its own read of this manifest (`lot-start`)
			const probe = probeFileAtRef({ root, ref: commit, path: PACKAGE_MANIFEST_FILE })
			return { refused: unread, ...('failed' in probe && { manifestRead: probe.read }) }
		}
	}
	const faults: WiringBriefFault[] =
		table.faults.length > 0 || !brief || !root || !commit
			? table.faults
			: wiringFaultsOf({
					rows: table.rows,
					feature: brief.feature,
					steps: brief.steps.length,
					scope,
					paths: wiringPathsOf({ root, commit, scope, rows: table.rows }),
					behaviours: brief.steps.map((step) => step.behaviours),
				})
	const refused = faults.map(function refusalOfFault(fault) {
		const field = fault.step === undefined ? 'plan' : `steps[${fault.step}]`
		const detail =
			fault.full === true && fault.values !== undefined
				? fillMessage({ template: WIRING_START_FULL_TEXT, values: fault.values })
				: fault.detail
		return refusalOf({ field, rule: 'wiring', detail })
	})
	return { refused }
}

/** The declaration the wiring check reads at `commit`, as a `wiring` refusal when it does not read. */
function unreadDeclarationRefusals(params: { root: string; commit: string }): LotStatusRefusal[] {
	const read = packageDeclarationAt(params)
	if (!('unread' in read)) return []
	return [refusalOf({ field: 'plan', rule: 'wiring', detail: read.unread.text })]
}

/** The identities of the real (not simulated) lots of the store. */
function realLotIdentities(location: StoreLocation | undefined): LotIdentity[] {
	if (!location) return []
	return listLotNames({ store: location.store }).flatMap(function identityOf(name): LotIdentity[] {
		const input = readLotStateInput({
			lotFolder: join(location.store, name),
			registry: location.registry,
		})
		return input && !input.identity.simulated ? [input.identity] : []
	})
}

/**
 * The brief's overlaps with the open real lots of the store (D12), a damaged lot named with its damage (P2.2), each
 * judged by the forecast (33CO 4.2, decision Q5): a met lot whose work reads is cleared - a new lot has no work, so no
 * conflict can exist - and the start goes ahead. One `overlap` refusal per other overlap: a damaged lot or one whose
 * scope does not read (as today), a met lock file (exclusive, Q2), a forecast that cannot run (unknown, fails closed);
 * with `overlapOk`, every overlap that names its paths is accepted instead (FIX-overlap-ok), a cleared one too. Skipped
 * when the scope's shape fails; refused entries are left out.
 */
function overlapFaults(params: {
	brief: Record<string, unknown>
	location: StoreLocation | undefined
	caseInsensitive: boolean
	pause?: SynchronousPause
	overlapOk?: boolean
	/** The stack parent's name: its scope is the lot's base, left out of the overlaps. */
	parent?: string
	/** The start's clock (`isStillStarting`). */
	now?: Date
	/** Settles the met lots: what landed leaves the overlaps. */
	settleMet?: SettleMet
}): {
	refused: LotStatusRefusal[]
	accepted: LotOverlap[]
	cleared: LotOverlap[]
	settle?: MetLotsSettled
} {
	const { location } = params
	const { entries } = scopeEntriesOf(params.brief.scope)
	if (!location || !entries) return { refused: [], accepted: [], cleared: [] }
	const met = overlappingOpenLots({
		store: location.store,
		registry: location.registry,
		scope: entries,
		caseInsensitive: params.caseInsensitive,
		pause: params.pause,
	}).filter((overlap) => overlap.name !== params.parent)
	// a met lot merged on the host but never closed holds nothing: settled, it leaves the overlaps
	const settle = met.length === 0 ? undefined : params.settleMet?.({ store: location.store, met })
	const judged = unsettledOf({ met, settle }).map((overlap) => ({
		overlap,
		hold: overlapHoldOf({ overlap, store: location.store, now: params.now ?? new Date() }),
	}))
	const accepted = params.overlapOk
		? judged.map(({ overlap }) => overlap).filter(isAcceptableOverlap)
		: []
	const refused = judged
		.filter(({ overlap, hold }) => hold !== undefined && !accepted.includes(overlap))
		.map(({ overlap, hold }) =>
			refusalOf({
				field: 'scope',
				rule: 'overlap',
				detail: `overlap with ${overlapLotLabelOf(overlap)}: ${overlapMetText(overlap)}${
					hold ? fillMessage({ template: OVERLAP_HOLD_NOTE, values: { hold } }) : ''
				}`,
			}),
		)
	const cleared = judged.filter(({ hold }) => hold === undefined).map(({ overlap }) => overlap)
	return { refused, accepted, cleared, ...(settle !== undefined && { settle }) }
}

/**
 * What still holds an overlap at a start or a scope re-check: `''` for a damaged lot or one whose scope does not read
 * (today's text says why), the exclusive text for a met lock file (decision Q2), the unknown reason when the met lot's
 * work cannot be read (its forecast against main, run and never written); undefined when the forecast clears it.
 */
export function overlapHoldOf(params: {
	overlap: LotOverlap
	store: string
	/** The clock a lot still starting is judged by (`isStillStarting`). */
	now: Date
}): string | undefined {
	const { overlap } = params
	if (!isAcceptableOverlap(overlap) || overlap.damage !== undefined) return ''
	if (overlap.exclusive !== undefined) return FORECAST_HOLD_TEXTS.exclusive
	// a met lot still starting has no work, so it cannot conflict (33CO 4.7, decision Q5): never a hold
	if (isStillStarting({ lotFolder: join(params.store, overlap.name), now: params.now }))
		return undefined
	const run = forecastLot({
		lotFolder: join(params.store, overlap.name),
		trigger: 'start',
		mainOnly: true,
	})
	const reason =
		'refusal' in run ? run.refusal : run.lines.find((line) => line.verdict === 'unknown')?.reason
	return reason === undefined
		? undefined
		: fillMessage({ template: FORECAST_HOLD_TEXTS.unknown, values: { reason } })
}

/**
 * Whether a lot is still starting: published under `START_WINDOW_MS` ago, its worktree not on disk and no worktree-add
 * step ended in its events. A lot whose events could not be written reads started once the window passes, so a
 * worktree gone missing reads unknown (fails closed) after at most that long.
 */
export function isStillStarting(params: { lotFolder: string; now: Date }): boolean {
	const { lotFolder, now } = params
	const worktree = readIdentity({ lotFolder })?.worktree
	if (worktree === null || worktree === undefined || existsSync(join(worktree, '.git')))
		return false
	const [first] = readTransitions({ lotFolder })
	const published = first === undefined ? Number.NaN : Date.parse(first.at)
	if (!(now.getTime() - published < START_WINDOW_MS)) return false
	return !readEvents({ file: join(lotFolder, STORE_FILES.events) }).events.some(
		(event) => event.kind === STEP_END_KIND && event.step === WORKTREE_ADD_STEP,
	)
}

/** The open lot `--on` names (`resolveStackParent`), or its refusal; undefined without `--on` or a repository. */
function stackParentOf(params: {
	argument: string | undefined
	repository: string | undefined
}): StackParent | { refusal: string } | undefined {
	if (params.argument === undefined || params.repository === undefined) return undefined
	return resolveStackParent({ argument: params.argument, repository: params.repository })
}

function hashOf(bytes: Buffer): string {
	return createHash(BRIEF_HASH_ALGORITHM).update(bytes).digest('hex')
}

function swapCase(text: string): string {
	return [...text]
		.map((letter) =>
			letter === letter.toUpperCase() ? letter.toLowerCase() : letter.toUpperCase(),
		)
		.join('')
}

/**
 * The main checkout (real path) the repository of the brief file names, resolved as `lot start` resolves it;
 * undefined when the file is no brief or its repository does not resolve.
 */
export function briefRepositoryOf(params: { briefFile: string }): string | undefined {
	const briefFile = resolve(params.briefFile)
	const read = readBriefFile(briefFile)
	if (read.refusal || !isRecord(read.value)) return undefined
	const repository = read.value.repository
	if (typeof repository !== 'string' || repository === '') return undefined
	return repositoryCheckoutOf({ value: repository, briefFolder: dirname(briefFile) }).main
}

/**
 * The public pieces of a brief's sections, as `briefTextFaults` checks them: a reference, a plan entry id and a link
 * are refused; a path is not (the render checks it against the lot's tree; the start has none to check it against).
 */
function sectionPiecesOf(
	sections: readonly BriefSection[] | undefined,
): { field: string; text: string; path: boolean; link: boolean }[] {
	return (sections ?? []).flatMap(function sectionTexts(section, index) {
		return [
			{
				field: `${SECTIONS_FIELD}[${index}].heading`,
				text: section.heading,
				path: false,
				link: true,
			},
			{ field: `${SECTIONS_FIELD}[${index}].text`, text: section.text, path: false, link: true },
		]
	})
}
