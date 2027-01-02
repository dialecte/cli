/**
 * The records of a lot folder read from disk, as `lotState` takes them: file reads only, no git and no child
 * process, so every reader of a state (the overlap, `status`) builds its input the same way.
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

import { isExclusivePath } from '../coordination/exclusive-paths.ts'
import { isPresent } from '../file-system.ts'
import { readAbandonedMarker, readRunMarker } from '../handover/handover-marker-read.ts'
import {
	entryOfFolder,
	readStoreEntries,
	registryOfCommonFolder,
} from '../handover/handover-store-read.ts'
import { HANDOVER_FILES } from '../handover/handover.constants.ts'
import { readLanding } from '../handover/land-record.ts'
import { readLiveLanded } from '../landing/landed-record.ts'
import { readAnswerFiles } from './answer-files.ts'
import { normaliseScopeEntry, overlaps } from './brief-scope.ts'
import { readIdentity } from './identity.ts'
import { readKeepDecision } from './keep-decisions.ts'
import { isCanceledByMarkerOnly, isClosedState, lotState } from './lot-state.ts'
import {
	answerDamageOf,
	entryDamageOf,
	briefDamageOf,
	identityDamageOf,
	markerDamageOf,
	scenarioDamageOf,
	transitionDamageOf,
} from './record-checks.ts'
import { readScenario } from './scenario-file.ts'
import { effectiveScopeOf, readScopeChanges } from './scope-changes.ts'
import { listLotFolderNames } from './store-folder.ts'
import {
	DAMAGED_OVERLAP_LABEL,
	MET_PAIRS_SEPARATOR,
	RECORD_DAMAGE_REASONS,
	REREAD_PAUSE_MS,
	SCOPE_UNREADABLE,
	NEXT_BRIEF_SUFFIX,
	STORE_FILES,
} from './store.constants.ts'
import { readTransitions } from './transitions.ts'

import type { LotStatusScope } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { KeepDecision } from './keep-decisions.types.ts'
import type {
	CheckedLotState,
	LotIdentity,
	LotOverlap,
	LotStateInput,
	LotStateReadParams,
	SynchronousPause,
} from './store.types.ts'

/** The hand-over registry of the repository whose store holds `lotFolder`: beside the store in the git common folder. */
export function registryOfLotFolder(lotFolder: string): string {
	return registryOfCommonFolder(commonFolderOfLotFolder(lotFolder))
}

/** The git common folder of the repository whose store holds `lotFolder` (`<common>/dialecte-lots/<name>`). */
export function commonFolderOfLotFolder(lotFolder: string): string {
	return dirname(dirname(lotFolder))
}

/**
 * The input of `lotState` for a lot folder: its identity, transitions and answers, the registry entry naming it,
 * its markers; a run marker counts only while its pid runs. Undefined when nothing is at the folder (no lot) or a
 * record does not hold (a damaged lot, one with an unreadable identity included).
 */
export function readLotStateInput(params: LotStateReadParams): LotStateInput | undefined {
	const checked = readCheckedLotState(params)
	return checked !== undefined && 'input' in checked ? checked.input : undefined
}

/**
 * The lot of a folder read once, its records validated once (`record-checks.ts`): its `lotState` input, or why it is
 * damaged (P2.1) - an identity that does not read, one naming another folder, a record that does not hold - with
 * its identity when that reads. Undefined only when nothing is at the folder. The registry entry is the one naming the
 * lot folder; the lot's landed fact (`landed.json`, written by the verbs that act on a merge) makes it committed. A
 * damage of the brief alone is read once more after a pause: a brief written between the read of the transitions and
 * of the brief reads as damage.
 */
export function readCheckedLotState(params: LotStateReadParams): CheckedLotState | undefined {
	const first = readLotOnce(params)
	if (first?.briefDamaged !== true) return first?.checked
	pauseThisThread(REREAD_PAUSE_MS)
	return readLotOnce(params)?.checked
}

/** One read of `readCheckedLotState`, saying when the only damage found is the brief's. */
function readLotOnce(
	params: LotStateReadParams,
): { checked: CheckedLotState; briefDamaged?: true } | undefined {
	const { lotFolder } = params
	if (!isPresent(lotFolder)) return undefined
	// the keep depends on no other record: read first, so a damaged lot keeps its keep (KEEP 3.2)
	const keep = keepOf({ lotFolder })
	const identity = readIdentity({ lotFolder })
	if (identity === undefined) {
		const damage = RECORD_DAMAGE_REASONS.identityUnreadable
		return { checked: { damage, identity: undefined, ...keep } }
	}
	// the name it holds is never printed: the folder's own name stands for the lot
	if (identity.name !== basename(lotFolder))
		return { checked: { damage: RECORD_DAMAGE_REASONS.identityName, identity, ...keep } }
	const transitions = readTransitions({ lotFolder })
	const answerFiles = readAnswerFiles({ lotFolder })
	const entries = params.entries ?? readStoreEntries(params.registry)
	const abandoned = readAbandonedMarker(lotFolder)
	// the reader leaves out a marker whose process is gone: row 2 counts only a live run
	const runMarker = readRunMarker(lotFolder)
	const registryEntry = entryOfFolder({ entries, folder: lotFolder })
	const landed = readLiveLanded({ lotFolder })
	const recordDamage =
		identityDamageOf(identity) ??
		firstDamageOf(transitions.map(transitionDamageOf)) ??
		firstDamageOf(answerFiles.map(answerDamageOf)) ??
		(registryEntry && entryDamageOf(registryEntry)) ??
		markerDamageOf(abandoned?.at) ??
		markerDamageOf(runMarker?.startedAt) ??
		(landed !== undefined && 'damage' in landed ? landed.damage : undefined) ??
		(identity.simulated ? scenarioDamageOf(readScenario({ lotFolder })) : undefined)
	if (recordDamage !== undefined) return { checked: { damage: recordDamage, identity, ...keep } }
	const briefDamage = briefDamageOf({
		briefHash: fileHashOf(join(lotFolder, STORE_FILES.brief)),
		nextHash: fileHashOf(join(lotFolder, `${STORE_FILES.brief}${NEXT_BRIEF_SUFFIX}`)),
		identity,
		transitions,
	})
	if (briefDamage !== undefined)
		return { checked: { damage: briefDamage, identity, ...keep }, briefDamaged: true }
	return {
		checked: {
			...keep,
			input: {
				identity,
				transitions,
				answers: answerFiles.map((file) => file.record),
				registryEntry,
				abandonedMarker: abandoned && { at: abandoned.at },
				runMarker,
				...landingOf({ lotFolder }),
				...(landed !== undefined && 'tip' in landed && { landed: { tip: landed.tip } }),
			},
		},
	}
}

/** The lot folder's keep as the checked result carries it: absent when the lot is not kept. */
function keepOf(params: { lotFolder: string }): { keep?: KeepDecision } {
	const keep = readKeepDecision(params)
	return keep === undefined ? {} : { keep }
}

/** The landing of a lot that lands through its change request: a landing record and no written hand-over. */
function landingOf(params: { lotFolder: string }): Pick<LotStateInput, 'landing'> {
	const landing = readLanding({ lotFolder: params.lotFolder })
	if (landing === undefined || isPresent(join(params.lotFolder, HANDOVER_FILES.lots))) return {}
	return { landing: { number: landing.number, url: landing.url } }
}

/** The first reason among the checks of a lot's records; undefined when every record holds. */
function firstDamageOf(reasons: readonly (string | undefined)[]): string | undefined {
	return reasons.find((reason) => reason !== undefined)
}

/**
 * The input read of a lot, settled: when `abandoned.json` is its only evidence of `canceled` (the residual seam of
 * row 2), `pause` waits once (100 ms) and the lot is read again, so an abandon a crossing run takes back reads
 * open. The pause blocks this thread when left out.
 */
export function settledLotStateInput(params: {
	input: LotStateInput
	lotFolder: string
	registry: string
	pause?: SynchronousPause
}): LotStateInput | undefined {
	if (!isCanceledByMarkerOnly(params.input)) return params.input
	const pause = params.pause ?? pauseThisThread
	pause(REREAD_PAUSE_MS)
	return readLotStateInput({ lotFolder: params.lotFolder, registry: params.registry })
}

/** Blocks this thread for `milliseconds` (the overlap check is synchronous). */
export function pauseThisThread(milliseconds: number): void {
	Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds)
}

/** D12: a lot whose scope another real lot must not overlap (not simulated, committed, canceled, nor failed by an overlap). */
export function isOpenRealLot(input: LotStateInput): boolean {
	if (input.identity.simulated) return false
	const { state } = lotState(input)
	if (isClosedState(state)) return false
	return !(state === 'failed' && input.transitions.at(-1)?.cause.kind === 'overlap')
}

/**
 * The open real lots of `store` (D12) a normalised `scope` overlaps, each with the pairs of entries that meet;
 * `except` (a lot name) is left out. Every lot folder is read (P2.2): a damaged lot is open until a person moves it
 * aside, with the scope of its `brief.json` when that reads as a list of texts, else holding every path; one whose
 * identity reads simulated holds none, as every simulated lot. An open lot whose records hold and whose brief gives
 * no scope holds every path too. The check never fails open on a record it cannot read.
 */
export function overlappingOpenLots(params: {
	store: string
	registry: string
	scope: readonly string[]
	caseInsensitive: boolean
	except?: string
	/** What waits before the one re-read of a lot only `abandoned.json` marks canceled; blocks the thread by default. */
	pause?: SynchronousPause
}): LotOverlap[] {
	const { store } = params
	// the registry read once for every lot; the one re-read of a marker-only lot reads it again
	const entries = readStoreEntries(params.registry)
	return listLotFolderNames({ store }).flatMap(function overlapOf(name): LotOverlap[] {
		if (name === params.except) return []
		const lotFolder = join(store, name)
		const checked = readCheckedLotState({ lotFolder, registry: params.registry, entries })
		if (checked === undefined) return []
		if ('damage' in checked)
			return damagedOverlapOf({ ...params, name, lotFolder, damage: checked.damage, checked })
		const first = checked.input
		// a simulated lot is never open: no re-read can change that
		const input = first.identity.simulated
			? first
			: settledLotStateInput({
					input: first,
					lotFolder,
					registry: params.registry,
					pause: params.pause,
				})
		if (!input || !isOpenRealLot(input)) return []
		const theirs = readBriefScope({ lotFolder })
		// a brief that gives no scope holds every path: the check never fails open
		if (theirs === undefined) return [{ name, met: [], everyPath: true }]
		const pairs = metPairsOf({ ...params, theirs })
		return pairs.met.length === 0 ? [] : [{ name, ...pairs }]
	})
}

/**
 * The overlap of a damaged lot: none when its identity reads simulated; every path when its brief gives no scope;
 * else the pairs that meet, as for any open lot.
 */
function damagedOverlapOf(params: {
	name: string
	lotFolder: string
	damage: string
	checked: { identity: LotIdentity | undefined }
	scope: readonly string[]
	caseInsensitive: boolean
}): LotOverlap[] {
	const { name, damage } = params
	if (params.checked.identity?.simulated === true) return []
	const theirs = readBriefScope({ lotFolder: params.lotFolder })
	if (theirs === undefined) return [{ name, met: [], damage, everyPath: true }]
	const pairs = metPairsOf({ ...params, theirs })
	return pairs.met.length === 0 ? [] : [{ name, ...pairs, damage }]
}

/**
 * Each pair of an entry of `scope` and an entry of `theirs` that overlap, as `<ours> meets <theirs>`, and among them
 * (only when there are some) the pairs with a lock-file side: exclusive, never shared (decision Q2).
 */
function metPairsOf(params: {
	scope: readonly string[]
	theirs: readonly string[]
	caseInsensitive: boolean
}): { met: string[]; exclusive?: string[] } {
	const { caseInsensitive } = params
	const pairs = params.scope.flatMap((entry) =>
		params.theirs
			.filter((other) => overlaps({ a: entry, b: other, caseInsensitive }))
			.map((other) => ({
				text: `${entry} meets ${other}`,
				exclusive: isExclusivePath(entry) || isExclusivePath(other),
			})),
	)
	const exclusive = pairs.filter((pair) => pair.exclusive).map((pair) => pair.text)
	return {
		met: pairs.map((pair) => pair.text),
		...(exclusive.length > 0 ? { exclusive } : {}),
	}
}

/**
 * How a refusal or a failure names the lot an overlap met: its name, with `(damaged: <reason>)` for a damaged lot.
 */
export function overlapLotLabelOf(overlap: LotOverlap): string {
	return overlap.damage === undefined
		? overlap.name
		: DAMAGED_OVERLAP_LABEL.replace('{name}', overlap.name).replace('{reason}', overlap.damage)
}

/** What met in an overlap: the pairs joined by `; `, or that the damaged lot's scope cannot be read. */
export function overlapMetText(overlap: LotOverlap): string {
	return overlap.everyPath === true ? SCOPE_UNREADABLE : overlap.met.join(MET_PAIRS_SEPARATOR)
}

/**
 * The lot's own effective scope (FIX-lot-scope D2, D11): the scope of its `brief.json` (its text entries), each entry
 * normalised, with the readable lines of its `scope-changes.jsonl` applied; none when the brief does not parse.
 */
export function readLotScope(params: { lotFolder: string }): string[] {
	const scope = briefScopeValueOf(params)
	if (!Array.isArray(scope)) return []
	return effectiveScopeOf({
		brief: scope.filter((entry): entry is string => typeof entry === 'string'),
		changes: readScopeChanges(params).changes,
	})
}

/**
 * A lot's scope as `lot status` and the card show it (FIX-lot-scope D7, D11): the brief's text entries normalised, the
 * effective scope (null when a change line does not read), the readable changes, and the unreadable count when any.
 */
export function lotScopeOf(params: { lotFolder: string }): LotStatusScope {
	const value = briefScopeValueOf(params)
	const brief = Array.isArray(value)
		? value.filter((entry): entry is string => typeof entry === 'string').map(normaliseScopeEntry)
		: []
	const { changes, unreadable } = readScopeChanges(params)
	if (unreadable > 0) return { brief, effective: null, changes, unreadable }
	return { brief, effective: effectiveScopeOf({ brief, changes }), changes }
}

/**
 * The effective scope another lot is checked against (FIX-lot-scope D2): its `brief.json` scope when that reads as a
 * list of texts, with every line of its `scope-changes.jsonl` applied; undefined - every path, the guard failing
 * closed - when the brief is missing, does not parse or its scope is no such list, or a scope change does not read.
 */
function readBriefScope(params: { lotFolder: string }): string[] | undefined {
	const scope = briefEntriesOf(params)
	if (scope === undefined) return undefined
	const { changes, unreadable } = readScopeChanges(params)
	if (unreadable > 0) return undefined
	return effectiveScopeOf({ brief: scope, changes })
}

/**
 * The number of steps of the lot's `brief.json` (33L1 D13): at least 1, and 1 when the brief is missing, does not
 * parse, or its steps are no list or an empty one.
 */
export function readBriefStepCount(params: { lotFolder: string }): number {
	const steps = briefValueOf({ lotFolder: params.lotFolder, field: 'steps' })
	return Array.isArray(steps) && steps.length > 0 ? steps.length : 1
}

/**
 * The scope entries of the lot's `brief.json`, as written: undefined when the brief is missing, does not parse, or its
 * scope is no list of texts (a lot no scope change can fix: a guard refuses it as damaged).
 */
export function briefEntriesOf(params: { lotFolder: string }): string[] | undefined {
	const scope = briefScopeValueOf(params)
	return Array.isArray(scope) && scope.every((entry) => typeof entry === 'string')
		? (scope as string[])
		: undefined
}

/** The `scope` value of the lot's `brief.json` as parsed; undefined when the brief is missing or does not parse. */
function briefScopeValueOf(params: { lotFolder: string }): unknown {
	return briefValueOf({ lotFolder: params.lotFolder, field: 'scope' })
}

/** A field of the lot's `brief.json` as parsed; undefined when the brief is missing or does not parse. */
export function briefValueOf(params: { lotFolder: string; field: string }): unknown {
	try {
		const brief: unknown = JSON.parse(
			readFileSync(join(params.lotFolder, STORE_FILES.brief), 'utf8'),
		)
		return (brief as Record<string, unknown> | null)?.[params.field]
	} catch {
		return undefined
	}
}

/** The sha256 (hex) of the file at `path`; undefined when there is none. */
function fileHashOf(path: string): string | undefined {
	try {
		return createHash('sha256').update(readFileSync(path)).digest('hex')
	} catch {
		return undefined
	}
}
