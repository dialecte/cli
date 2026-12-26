import { caseEventsOf } from '../../../test/lot-station-workspace.ts'
import { fakeClaudeRowOf } from '../../factory/runner/__tests__/fake-agent-row.ts'
/**
 * What the `runStation` cases on a real lot share: a scratch lot at a walk position, a scripted Claude fake as the
 * pinned row, the run started over the deps of the runner kit, and the recorded events read back. The run is awaited
 * and the state home and the fake are disposed after the check, whatever it did.
 */
import { lockFilesOf } from '../../factory/runner/__tests__/lifecycle-kit.ts'
import { runStation } from '../../factory/runner/station/run-station.ts'
import { runnerDepsOf, runnerLotOf } from './runner-station-kit.ts'

import type { StationLot } from '../../../test/lot-station-workspace.types.ts'
import type { FakeAcpScript } from '../../factory/runner/__tests__/fake-acp-script.types.ts'
import type { FakeAgent } from '../../factory/runner/__tests__/fake-agent-row.ts'
import type { ShortStateHome } from '../../factory/runner/__tests__/relay-kit.ts'
import type { PinnedAgent } from '../../factory/runner/runner.types.ts'
import type {
	RunBounds,
	RunnerDeps,
	StationRunRefusal,
	StationRunReport,
	StationStarted,
} from '../../factory/runner/station/station-run.types.ts'
import type { LotEvent } from '../../lib/events/event.types.ts'

/** What one case asks: the lot's walk position, the fake's script, and the changes to the row, the bounds and the deps. */
export type StationCaseParams = {
	station: string
	step?: number
	round?: number
	/** The fake's script, or a function of the lot (a path of its worktree goes in a script). */
	script: Partial<FakeAcpScript> | ((lot: StationLot) => Partial<FakeAcpScript>)
	row?: Partial<PinnedAgent>
	bounds?: RunBounds
	/** Changes to the deps; given the base deps, the lot and the fake, so a hook can watch them. */
	deps?(params: { base: RunnerDeps; lot: StationLot; fake: FakeAgent }): Partial<RunnerDeps>
}

/** A run started, and what to read of it meanwhile. */
export type StationCase = {
	lot: StationLot
	fake: FakeAgent
	home: ShortStateHome
	/** Every line the run printed through `deps.out`, in order. */
	lines: string[]
	/** Every started report the run told, in order. */
	started: StationStarted[]
	/** The run's answer: awaited by the case, and by the disposal. */
	running: Promise<StationRunReport | StationRunRefusal>
	/** The events the case's own calls wrote, the walk's records left out. */
	recorded(): LotEvent[]
	/** The session lock files under the case's state home. */
	locks(): readonly string[]
}

/** The fields of `event` named in `keys` that it holds, as a record: what a case compares with a literal. */
export function pickOf(params: {
	event: LotEvent | undefined
	keys: readonly string[]
}): Record<string, unknown> {
	const { event } = params
	if (event === undefined) return {}
	return Object.fromEntries(
		params.keys.flatMap(function entryOf(key) {
			return key in event ? [[key, event[key]]] : []
		}),
	)
}

/** The `station.start` and the `station.end` of a case's events (the first of each). */
export function startAndEndOf(events: readonly LotEvent[]): {
	start: LotEvent | undefined
	end: LotEvent | undefined
} {
	return {
		start: events.find((event) => event.kind === 'station.start'),
		end: events.find((event) => event.kind === 'station.end'),
	}
}

/** Starts `runStation` on a fresh lot and a fake, runs `check`, then awaits the run and disposes the state home and the fake. */
export async function withStationCase(
	params: StationCaseParams & { check(run: StationCase): Promise<void> },
): Promise<void> {
	const lot = runnerLotOf({ station: params.station, step: params.step, round: params.round })
	const script = typeof params.script === 'function' ? params.script(lot) : params.script
	const fake = fakeClaudeRowOf({ script })
	const lines: string[] = []
	const kit = runnerDepsOf({
		lot,
		rows: { acp: [{ ...fake.row, ...params.row }] },
		bounds: params.bounds,
		out: (line) => lines.push(line),
	})
	const deps: RunnerDeps = {
		...kit.deps,
		...params.deps?.({ base: kit.deps, lot, fake }),
	}
	const started: StationStarted[] = []
	const running = runStation({
		lot: lot.name,
		cwd: lot.worktree,
		deps,
		onStarted: (report) => started.push(report),
	})
	try {
		await params.check({
			lot,
			fake,
			home: kit.home,
			lines,
			started,
			running,
			recorded: () => caseEventsOf(lot),
			locks: () => lockFilesOf(kit.home.path),
		})
	} finally {
		await running.catch(() => undefined)
		kit.home.dispose()
		fake.dispose()
	}
}
