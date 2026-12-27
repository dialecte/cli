/**
 * `dialecte lot station <id> skip <station> --step <n>|--round <n> --by <who> --reason <why> [--json]` (NXT-1 D2): a
 * person, from the main checkout, signs the skip of the walk's next test review or review; one line appended to the lot's
 * `station-skips.jsonl`, no station event. Every refusal exits 2 and writes nothing.
 */
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { JSON_FLAG } from '../lib/parse-invocation.constants.ts'
import { jsonOf, textOf } from '../lib/print/print.ts'
import { isOneLine } from '../lib/review-rounds/option-checks.ts'
import { readArguments } from '../lib/review-rounds/round-arguments.ts'
import { lotFailureExit, lotRefusalExit } from '../lib/store/lot-exits.ts'
import { runningEndCommandOf } from '../lib/store/lot-next.ts'
import { overlapGoAheadRefusal } from '../lib/store/lot-overlaps.ts'
import { readLotStateInput, registryOfLotFolder } from '../lib/store/lot-records.ts'
import { folderPlanEntryIds } from '../lib/store/public-text.ts'
import { noLotRefusal, requiredLotOf } from '../lib/store/resolve-lot.ts'
import { signerRefusalOf } from '../lib/store/signer-rules.ts'
import { positionOf, walkStationOf } from '../lib/store/station-order.ts'
import { readStationNext } from '../lib/store/station-records.ts'
import {
	SKIPPABLE_STATIONS,
	STATION_SKIP_REASON_LIMIT,
	STATION_SKIP_SCHEMA,
} from '../lib/store/station-skips.constants.ts'
import { appendStationSkip } from '../lib/store/station-skips.ts'
import { STATION_NEXT_COMMANDS } from '../lib/store/store.constants.ts'
import {
	SKIP_FLAGS,
	SKIP_LINES,
	SKIP_NEXT_NAMES,
	SKIP_VALUE_OPTIONS,
	SKIP_VERB,
	SKIPPABLE_SEPARATOR,
} from './lot-station-skip.constants.ts'

import type { LotStatusStation } from '../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { StationSkip } from '../factory/json-schema/generated/station-skip.schema.generated.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { StationSkipRequest } from '../lib/store/station-skips.types.ts'
import type { StationNext } from '../lib/store/store.types.ts'

/** `lot station <id> skip <station> ...`: the words after `station`, checked in order, then the one append. */
export function lotStationSkip(params: {
	cwd: string
	argv: readonly string[]
	now: Date | undefined
}): CommandResult {
	const request = skipRequestOf({ argv: params.argv })
	if (request === undefined)
		return lotRefusalExit({ lines: [SKIP_LINES.usage], json: params.argv.includes(JSON_FLAG) })
	const { json, by } = request
	const required = requiredLotOf({ argument: request.id, cwd: params.cwd, mode: 'write' })
	if ('exitCode' in required) return lotRefusalExit({ lines: required.lines, json })
	const lotFolder = required.lot
	const signer = signerRefusalOf({
		form: 'station.skip',
		verb: SKIP_VERB,
		by,
		cwd: params.cwd,
		lotFolder,
	})
	if (signer !== undefined) return lotRefusalExit({ lines: [signer], json })
	const input = readLotStateInput({ lotFolder, registry: registryOfLotFolder(lotFolder) })
	if (input === undefined) return lotRefusalExit({ lines: [noLotRefusal(request.id)], json })
	const { name, repository } = input.identity
	const refusal =
		reasonRefusalOf({ request, root: repository, lotFolder }) ??
		walkRefusalOf({ request, lot: name, station: readStationNext({ lotFolder, input }) })
	if (refusal !== undefined) return lotRefusalExit({ lines: [refusal], json })
	const skip = skipOf({ request, now: params.now ?? new Date() })
	if (skip === undefined) return lotRefusalExit({ lines: [SKIP_LINES.usage], json })
	try {
		appendStationSkip({ lotFolder, skip })
	} catch (error) {
		const message = (error as Error).message
		return lotFailureExit({
			lines: [fillMessage({ template: SKIP_LINES.writeFailure, values: { lot: name, message } })],
			json,
		})
	}
	if (json) return { exitCode: 0, output: jsonOf({ lot: name, skip, written: true }, 2) }
	const values = {
		lot: name,
		station: skip.station,
		place: placeOf(request),
		by,
		reason: skip.reason,
	}
	return { exitCode: 0, output: textOf([fillMessage({ template: SKIP_LINES.skipped, values })]) }
}

/**
 * The request the words make: `<id> skip <station>`, `--by` and `--reason` each one line, `--step` and `--round` each an
 * integer from 1; undefined for any other shape (the usage line answers it).
 */
function skipRequestOf(params: { argv: readonly string[] }): StationSkipRequest | undefined {
	const read = readArguments({
		argv: params.argv,
		valueOptions: SKIP_VALUE_OPTIONS,
		flags: SKIP_FLAGS,
	})
	if (typeof read === 'string' || read.words.length !== 3) return undefined
	const [id, , station] = read.words
	const by = read.values.get('by')
	const reason = read.values.get('reason')
	const step = countOf(read.values.get('step'))
	const round = countOf(read.values.get('round'))
	if (!isOneLine(by) || !isOneLine(reason) || step === null || round === null) return undefined
	return {
		id,
		station,
		...(step !== undefined && { step }),
		...(round !== undefined && { round }),
		by,
		reason,
		json: read.flags.has('json'),
	}
}

/** A count option's value: undefined when not given, null when it is no integer from 1. */
function countOf(value: string | undefined): number | undefined | null {
	if (value === undefined) return undefined
	const count = Number(value)
	return Number.isInteger(count) && count >= 1 ? count : null
}

/** Why the reason may not be recorded: over the limit, or a forbidden word, a path, a link, a reference or a plan id. */
function reasonRefusalOf(params: {
	request: StationSkipRequest
	root: string
	lotFolder: string
}): string | undefined {
	const { request } = params
	if (request.reason.length > STATION_SKIP_REASON_LIMIT)
		return fillMessage({
			template: SKIP_LINES.overLimit,
			values: {
				length: String(request.reason.length),
				limit: String(STATION_SKIP_REASON_LIMIT),
			},
		})
	return overlapGoAheadRefusal({
		root: params.root,
		verb: SKIP_VERB,
		by: request.by,
		reason: request.reason,
		ids: folderPlanEntryIds({ folder: params.lotFolder }),
	})
}

/**
 * Why the walk does not let the station be skipped: a station never skipped, its open run, or a walk whose next is not
 * that station at that step or round (a simulated lot has no walk: nothing to skip).
 */
function walkRefusalOf(params: {
	request: StationSkipRequest
	lot: string
	station: StationNext | null
}): string | undefined {
	const { request, lot } = params
	if (!(SKIPPABLE_STATIONS as readonly string[]).includes(request.station))
		return fillMessage({
			template: SKIP_LINES.notSkippable,
			values: {
				station: request.station,
				skippable: SKIPPABLE_STATIONS.join(SKIPPABLE_SEPARATOR),
			},
		})
	const next = params.station?.next
	const run = params.station?.run ?? null
	if (next?.kind === 'running' && next.station !== null && run !== null)
		if (walkStationOf(next.station) === request.station)
			return fillMessage({
				template: SKIP_LINES.running,
				values: {
					station: request.station,
					why: next.why,
					end: runningEndCommandOf({ name: lot, station: next.station, run }),
				},
			})
	if (next !== undefined && isNextOf({ next, request })) return undefined
	return fillMessage({
		template: SKIP_LINES.notNext,
		values: {
			lot,
			next: next === undefined ? 'none' : nextNameOf(next),
			why: next?.why ?? '',
			station: request.station,
			place: placeOf(request),
		},
	})
}

/** Whether the walk's next is the request's station at its place, the other place left out. */
function isNextOf(params: { next: LotStatusStation; request: StationSkipRequest }): boolean {
	const { next, request } = params
	return (
		next.kind === 'station' &&
		next.station === request.station &&
		(request.step ?? null) === next.step &&
		(request.round ?? null) === next.round
	)
}

/** The walk's next in words: its station or check at its position, else its kind. */
function nextNameOf(next: LotStatusStation): string {
	const position = positionOf(next)
	if ((next.kind === 'station' || next.kind === 'running') && next.station !== null)
		return fillMessage({
			template: SKIP_NEXT_NAMES.station,
			values: { station: next.station, position },
		})
	if (next.kind === 'check' && next.check !== null)
		return fillMessage({ template: SKIP_NEXT_NAMES.check, values: { check: next.check, position } })
	return fillMessage({ template: SKIP_NEXT_NAMES.other, values: { kind: next.kind } })
}

/** ` --step <n>` or ` --round <n>` as the request names it; empty when it names neither. */
function placeOf(request: Pick<StationSkipRequest, 'step' | 'round'>): string {
	if (request.step !== undefined)
		return fillMessage({
			template: STATION_NEXT_COMMANDS.step,
			values: { step: String(request.step) },
		})
	if (request.round !== undefined)
		return fillMessage({
			template: STATION_NEXT_COMMANDS.round,
			values: { round: String(request.round) },
		})
	return ''
}

/** The line a request appends: a test review at its step or a review at its round; undefined for any other request. */
function skipOf(params: { request: StationSkipRequest; now: Date }): StationSkip | undefined {
	const { request } = params
	const signed = {
		schema: STATION_SKIP_SCHEMA,
		at: params.now.toISOString(),
		by: request.by,
		reason: request.reason,
	}
	if (request.station === 'test-reviewer' && request.step !== undefined)
		return { ...signed, station: request.station, step: request.step }
	if (request.station === 'reviewer' && request.round !== undefined)
		return { ...signed, station: request.station, round: request.round }
	return undefined
}
