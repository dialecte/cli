/** What the runner cases on a real lot share: a scratch lot at a walk position, the deps over `defaultRunnerDeps`, the events read back. */
import { mkdirSync } from 'node:fs'

import {
	createStationLot,
	recordWalkUpTo,
	workplaceOf,
} from '../../../test/lot-station-workspace.ts'
import { schemasOf } from '../../../test/schema-closure.ts'
import { shortStateHome } from '../../factory/runner/__tests__/relay-kit.ts'
import { RUN_BUDGET } from '../../factory/runner/run-budget.constants.ts'
import { createSystemClock } from '../../lib/progress/system-clock.ts'
import { defaultRunnerDeps } from '../runner-deps.ts'

import type { StationLot } from '../../../test/lot-station-workspace.types.ts'
import type { JsonSchemas } from '../../factory/json-schema/json-schema.types.ts'
import type { ShortStateHome } from '../../factory/runner/__tests__/relay-kit.ts'
import type { PrintAgent } from '../../factory/runner/fallback/print-agent.types.ts'
import type { Clock, PinnedAgent } from '../../factory/runner/runner.types.ts'
import type { RunBounds, RunnerDeps } from '../../factory/runner/station/station-run.types.ts'
import type { LotEvent } from '../../lib/events/event.types.ts'

/** The stall bound of the kit: a run nobody answers ends in seconds, under the suite's `testTimeout`. */
const KIT_STALL_MILLISECONDS = 5_000

/** The deps of a case and the state home they point at; the case disposes the home after awaiting its run. */
export type RunnerDepsKit = { deps: RunnerDeps; home: ShortStateHome }

/** A scratch lot whose walk names `station` next (at `step` or `round`), its worktree folder made. */
export function runnerLotOf(params: {
	station: string
	step?: number
	round?: number
}): StationLot {
	const lot = createStationLot()
	workplaceOf({ lot })
	mkdirSync(lot.worktree, { recursive: true })
	recordWalkUpTo({ lot, station: params.station, step: params.step, round: params.round })
	return lot
}

/**
 * The deps over `defaultRunnerDeps`: the state home is always the relay kit's short one (no case touches the real
 * one), the clock the real one (a stall bound fires in real time), the bounds a 5 s stall and the default budget.
 */
export function runnerDepsOf(params: {
	lot: StationLot
	rows: { acp: readonly PinnedAgent[]; print?: readonly PrintAgent[] }
	clock?: Clock
	bounds?: RunBounds
	platform?: NodeJS.Platform
	out?(line: string): void
}): RunnerDepsKit {
	const home = shortStateHome()
	const base = defaultRunnerDeps({
		env: { ...process.env, ...home.env },
		cwd: params.lot.cwd,
		out: params.out ?? discardLine,
	})
	const deps: RunnerDeps = {
		...base,
		rows: { acp: params.rows.acp, print: params.rows.print ?? [] },
		clock: params.clock ?? createSystemClock(),
		stateHome: { environment: home.env },
		bounds: params.bounds ?? { stallMs: KIT_STALL_MILLISECONDS, budget: RUN_BUDGET },
		...(params.platform === undefined ? {} : { platform: params.platform }),
	}
	return { deps, home }
}

function discardLine(): void {}

/** The `station.end` events of a lot's events. */
export function endWordsOf(events: readonly LotEvent[]): LotEvent[] {
	return events.filter(function isEnd(event) {
		return event.kind === 'station.end'
	})
}

/** The `runner` field of each event that holds one, in order. */
export function runnerOf(events: readonly LotEvent[]): unknown[] {
	return events.flatMap(function fieldOf(event) {
		return 'runner' in event ? [event.runner] : []
	})
}

/** `text` parsed as JSON, or undefined when it is not: no throw, for every `--json` row. */
export function parsedJsonOf(params: { text: string }): unknown | undefined {
	try {
		return JSON.parse(params.text) as unknown
	} catch {
		return undefined
	}
}

/** The schemas an `--json` object is checked against: the runner schema and the siblings its refs reach (`lot-exit`). */
export function runnerSchemasOf(): JsonSchemas {
	return schemasOf({ root: 'runner.schema.json' })
}
