/**
 * The order a station start follows (NXT-1 D1): one pure reader over the walk's next, no second walk, and the line a
 * refused start prints.
 */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { runningEndCommandOf, stationCommandOf } from './lot-next.ts'
import { EDIT_STATIONS, STATION_NAMES, STEP_STATIONS } from './next-station.constants.ts'
import { CHECK_REPAIRS, STATION_ORDER_LINES, WALK_STATION_OF } from './station-order.constants.ts'
import { SKIPPABLE_STATIONS } from './station-skips.constants.ts'
import { CHECK_NEXT_COMMANDS, STATION_NEXT_COMMANDS } from './store.constants.ts'

import type { LotStatusStation } from '../../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { StationName } from './next-station.types.ts'
import type {
	CheckStartParams,
	StationOrderParams,
	StationOrderRefusal,
	StationWaiting,
} from './station-order.types.ts'
import type { StationNext } from './store.types.ts'

/**
 * The refusal of a start that does not follow the walk's next; undefined when it does or is not enforced. In order: a
 * running station (an edit station refuses every start, another all but its own retry), a name outside the walk's
 * stations, a test re-entry of a brief step, then the walk's station at its step and round, the station that repairs
 * the check, nothing while a snapshot is next; any other next (and a simulated lot) is not enforced.
 */
export function stationOrderRefusalOf(params: StationOrderParams): StationOrderRefusal | undefined {
	const { next } = params
	if (next === null) return undefined
	const station = walkStationOf(params.station)
	if (next.kind === 'running') {
		const running = walkStationOf(next.station ?? '')
		return isEdit(running) || running !== station ? { next } : undefined
	}
	if (!isWalkStation(station)) return undefined
	if (isTestReentry({ ...params, station })) return undefined
	if (followsNext({ ...params, next, station })) return undefined
	const waiting = refusedWaitOf({ ...params, next, station })
	return waiting === undefined ? { next } : { next, waiting }
}

/**
 * Whether a start of one of the walk's stations follows a next that is no running station: the walk's station at its
 * step and round, the station that repairs the check, nothing while a snapshot is next, anything else not enforced.
 */
function followsNext(params: CheckStartParams): boolean {
	const { next, station } = params
	if (next.kind === 'station')
		return (
			station === walkStationOf(next.station ?? '') &&
			(params.step ?? null) === next.step &&
			(params.round ?? null) === next.round
		)
	if (next.kind === 'check') return isLaterStepRepair(params) || repairsCheck(params)
	return next.kind !== 'snapshot'
}

/** The walk's name of a station: `implementer-strong` is the walk's `implementer`; every other name as it is. */
export function walkStationOf(name: string): string {
	return WALK_STATION_OF[name] ?? name
}

/**
 * The line a refused start prints: the walk's next station (a skippable review adds the person's skip), the running
 * station and its end line, the check and its command, or the snapshot and its command.
 */
export function stationOrderLineOf(params: {
	verb: string
	lot: string
	station: StationNext
	/** The refused later step's start and the step it waits for (STP-1 D7). */
	waiting?: StationWaiting
}): string {
	const { verb, lot } = params
	const { next, run } = params.station
	const values = { verb, lot, why: next.why, position: positionOf(next) }
	if (next.kind === 'running' && next.station !== null && run !== null)
		return fillMessage({
			template: STATION_ORDER_LINES.running,
			values: {
				...values,
				station: next.station,
				end: runningEndCommandOf({ name: lot, station: next.station, run }),
			},
		})
	if (next.kind === 'check' && next.check !== null)
		return `${fillMessage({
			template: STATION_ORDER_LINES.check,
			values: { ...values, check: next.check, command: CHECK_NEXT_COMMANDS[next.check] },
		})}${waitsTailOf({ lot, waiting: params.waiting })}`
	if (next.kind === 'snapshot') {
		const round = String(next.round)
		const command = fillMessage({
			template: STATION_NEXT_COMMANDS.snapshot,
			values: { name: lot, round },
		})
		return fillMessage({
			template: STATION_ORDER_LINES.snapshot,
			values: { ...values, round, command },
		})
	}
	const station = next.station ?? ''
	const line = fillMessage({
		template: STATION_ORDER_LINES.station,
		values: { ...values, station },
	})
	if (!(SKIPPABLE_STATIONS as readonly string[]).includes(station)) return line
	return `${line}${fillMessage({ template: STATION_ORDER_LINES.skip, values: { lot, station, place: placeOf(next) } })}`
}

/**
 * The tail naming the step a refused later step's start waits for and the command the walk asks for it; a test-writer's
 * command is followed by the red that keeps its window (STP-1 D7). Empty when no step is waiting or the walk has no
 * command for it.
 */
function waitsTailOf(params: { lot: string; waiting?: StationWaiting }): string {
	const { waiting } = params
	if (waiting === undefined) return ''
	const command = stationCommandOf({ name: params.lot, station: { next: waiting.next, run: null } })
	if (command === undefined) return ''
	const isWriter = waiting.next.kind === 'station' && waiting.next.station === 'test-writer'
	return fillMessage({
		template: isWriter ? STATION_ORDER_LINES.waitsThenRed : STATION_ORDER_LINES.waits,
		values: {
			station: waiting.station,
			step: String(waiting.step),
			waiting: String(waiting.next.step),
			command,
			red: CHECK_NEXT_COMMANDS['tdd-red'],
		},
	})
}

/** ` (step <n>)` or ` (round <n>)` when the walk names one; empty otherwise. */
export function positionOf(next: Pick<LotStatusStation, 'step' | 'round'>): string {
	if (next.step !== null)
		return fillMessage({ template: STATION_ORDER_LINES.step, values: { step: String(next.step) } })
	if (next.round !== null)
		return fillMessage({
			template: STATION_ORDER_LINES.round,
			values: { round: String(next.round) },
		})
	return ''
}

/** ` --step <n>` or ` --round <n>` as the walk names it; empty otherwise. */
function placeOf(next: Pick<LotStatusStation, 'step' | 'round'>): string {
	if (next.step !== null)
		return fillMessage({
			template: STATION_NEXT_COMMANDS.step,
			values: { step: String(next.step) },
		})
	if (next.round !== null)
		return fillMessage({
			template: STATION_NEXT_COMMANDS.round,
			values: { round: String(next.round) },
		})
	return ''
}

/**
 * Whether the start repairs the check the walk asks for: a station of its row, at the check's step for a step check;
 * for a round's check, a step station re-entering a brief step or the round's own fixer; any for a closing check.
 */
function repairsCheck(params: CheckStartParams): boolean {
	const { next, station } = params
	if (next.check === null || !CHECK_REPAIRS[next.check].includes(station)) return false
	const stepStation = STEP_STATIONS.includes(station)
	if (next.step !== null) return stepStation && params.step === next.step
	if (next.round === null) return true
	return stepStation ? isBriefStep(params) : params.round === next.round
}

/**
 * Whether the start is a later step's station that repairs a step-level `tdd-green` of step n (STP-1 A-14, D7): the
 * whole green fails on a later step's cases, so the start the walk names for the waiting step w is admitted (its
 * implementer, or its test reviewer), and so is the implementer of a done step below w.
 */
function isLaterStepRepair(params: CheckStartParams): boolean {
	if (!isLaterStepShape(params) || params.stepNexts === undefined) return false
	const waiting = waitingStepOf(params)
	if (waiting === undefined) return params.station === 'implementer'
	if (params.step === waiting.step) return namesStart({ ...waiting, station: params.station })
	return params.station === 'implementer' && (params.step ?? 0) < waiting.step
}

/** Whether the walk's next for step w is a station at step w that the start names. */
function namesStart(params: {
	step: number
	next: LotStatusStation
	station: StationName
}): boolean {
	const { next } = params
	return (
		next.kind === 'station' &&
		next.step === params.step &&
		walkStationOf(next.station ?? '') === params.station
	)
}

/**
 * The walk's next for the step a refused later step's start waits for, when that step is at or below the start's;
 * undefined when the start is not a later step's or nothing waits.
 */
function refusedWaitOf(params: CheckStartParams): LotStatusStation | undefined {
	if (!isLaterStepShape(params)) return undefined
	const waiting = waitingStepOf(params)
	return waiting !== undefined && waiting.step <= (params.step ?? 0) ? waiting.next : undefined
}

/** Whether the start is a test reviewer or implementer of a brief step m above the step n of a `tdd-green` check. */
function isLaterStepShape(params: CheckStartParams): boolean {
	const { next, station, step } = params
	return (
		next.kind === 'check' &&
		next.check === 'tdd-green' &&
		next.step !== null &&
		(station === 'implementer' || station === 'test-reviewer') &&
		isBriefStep(params) &&
		step !== undefined &&
		step > next.step
	)
}

/** The waiting step w: the lowest brief step above the check's step whose next is not null, with that next. */
function waitingStepOf(
	params: CheckStartParams,
): { step: number; next: LotStatusStation } | undefined {
	const { stepNexts, next } = params
	if (stepNexts === undefined || next.step === null) return undefined
	for (let step = next.step + 1; step <= params.steps; step++) {
		const stepNext = stepNexts.get(step)
		if (stepNext !== null && stepNext !== undefined) return { step, next: stepNext }
	}
	return undefined
}

/** A test-writer start of a brief step: always allowed (the revise route re-walks that step). */
function isTestReentry(params: { station: StationName; steps: number; step?: number }): boolean {
	return params.station === 'test-writer' && isBriefStep(params)
}

/** Whether `step` is one of the brief's steps. */
function isBriefStep(params: { steps: number; step?: number }): boolean {
	const { step } = params
	return step !== undefined && step >= 1 && step <= params.steps
}

/** Whether a name is one of the walk's seven stations. */
function isWalkStation(name: string): name is StationName {
	return (STATION_NAMES as readonly string[]).includes(name)
}

/** Whether a walk name is an edit station. */
function isEdit(name: string): boolean {
	return isWalkStation(name) && EDIT_STATIONS.includes(name)
}
