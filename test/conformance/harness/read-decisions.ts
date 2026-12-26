/** What a played lot decided. */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { readEvents } from '../../../src/lib/events/read-events.ts'
import { JSON_FLAG } from '../../../src/lib/parse-invocation.constants.ts'
import { STORE_FILES } from '../../../src/lib/store/store.constants.ts'
import { git } from '../../scratch-repository.ts'
import { WORLD_LAYOUT } from './create-world.constants.ts'
import {
	DROPPED_KINDS,
	ENVELOPE_NOT_A_DECISION,
	NOT_A_DECISION,
	STATION_END_KIND,
} from './read-decisions.constants.ts'

import type { LotEvent } from '../../../src/lib/events/event.types.ts'
import type { PlayedTurn, RunCli } from './play-walk.types.ts'
import type {
	DecidedPosition,
	Decisions,
	LotPlaces,
	ReadDecisionsParams,
} from './read-decisions.types.ts'

/** The decisions of the lot `params.walk` played in `params.world`; throws when there is nothing to read. */
export async function readDecisions(params: ReadDecisionsParams): Promise<Decisions> {
	const { world, walk, run } = params
	const answer = await readAnswer({
		run,
		argv: ['lot', 'status', walk.lot],
		cwd: world.repository,
	})
	const { folder, worktree } = answer as LotPlaces
	return {
		positions: positionsOf({ turns: walk.turns }),
		events: decidedEvents({ file: join(folder, STORE_FILES.events) }),
		tdd: await readCases({ run, worktree }),
		tree: git({
			root: join(world.folder, WORLD_LAYOUT.remote),
			args: ['rev-parse', 'main^{tree}'],
		}).trim(),
	}
}

/** The turns between stations: a station's own turns differ by who does it, and its events hold them. */
function positionsOf(params: { turns: readonly PlayedTurn[] }): DecidedPosition[] {
	return params.turns
		.filter((turn) => turn.station === null)
		.map(({ state, kind, step, verb, exit }) => ({ state, kind, step, verb, exit }))
}

/** The events of the file that are decisions; throws on a file that is absent or cannot be trusted whole. */
function decidedEvents(params: { file: string }): Record<string, unknown>[] {
	const { file } = params
	// the store's reader answers no event for a file that is not there
	if (!existsSync(file)) throw new Error(`no events file: ${file}`)
	const { events, damaged, unknownKinds, unknownFields } = readEvents({ file })
	if (damaged + unknownKinds + unknownFields > 0)
		throw new Error(
			`${file}: ${damaged} damaged line(s), ${unknownKinds} unknown kind(s), ${unknownFields} unknown field(s)`,
		)
	if (!events.some((event) => event.kind === STATION_END_KIND))
		throw new Error(`no ${STATION_END_KIND} in ${file}`)
	return events.filter((event) => !DROPPED_KINDS.includes(event.kind)).map(decisionsOfEvent)
}

function decisionsOfEvent(event: LotEvent): Record<string, unknown> {
	const omitted = [...ENVELOPE_NOT_A_DECISION, ...(NOT_A_DECISION[event.kind] ?? [])]
	const complete = event.kind === STATION_END_KIND ? { ...event, exit: event.exit ?? 0 } : event
	return Object.fromEntries(Object.entries(complete).filter(([name]) => !omitted.includes(name)))
}

/** `tdd status --json`, which reads the lot of the folder it runs in; throws when it lists no case. */
async function readCases(params: {
	run: RunCli
	worktree: string | null
}): Promise<Decisions['tdd']> {
	const { run, worktree } = params
	if (worktree === null || !existsSync(worktree))
		throw new Error(`tdd status: the lot's worktree is gone: ${worktree}`)
	const answer = await readAnswer({ run, argv: ['tdd', 'status'], cwd: worktree })
	const tdd = answer as Decisions['tdd']
	if (tdd.cases.length === 0) throw new Error(`tdd status lists no case in ${worktree}`)
	return tdd
}

/** The JSON a command answers; throws when it exits otherwise than 0 or is killed. */
async function readAnswer(params: { run: RunCli; argv: string[]; cwd: string }): Promise<unknown> {
	const { run, argv, cwd } = params
	const answer = await run({ argv: [...argv, JSON_FLAG], cwd })
	if (answer.exitCode !== 0 || answer.timedOut) {
		const how = answer.timedOut ? 'was killed' : `exited ${answer.exitCode}`
		throw new Error(`${argv.join(' ')} ${how}: ${answer.stderr || answer.stdout}`)
	}
	return JSON.parse(answer.stdout)
}
