import type { LotStatusJson } from '../../../src/factory/json-schema/generated/lot-status.schema.generated.ts'
import type { World } from './create-world.types.ts'
import type { PlayedTurn, PlayedWalk, RunCli } from './play-walk.types.ts'

export type ReadDecisionsParams = {
	world: World
	walk: PlayedWalk
	run: RunCli
}

/** Per kind of event, the fields that may differ between two walks that decide the same. */
export type NotADecision = Readonly<Record<string, readonly string[]>>

/** A turn of the walk between stations. */
export type DecidedPosition = Pick<PlayedTurn, 'state' | 'kind' | 'step' | 'verb' | 'exit'>

/** What a played lot decided, whoever did its stations. */
export type Decisions = {
	positions: DecidedPosition[]
	/** The lot's events, each without the fields of its kind that are no decision. */
	events: Record<string, unknown>[]
	/** `tdd status --json`, whole. */
	tdd: { cases: readonly unknown[] } & Record<string, unknown>
	/** The tree of the `main` of the world's remote. */
	tree: string
}

/** What the reader reads of `lot status --json`. */
export type LotPlaces = Pick<LotStatusJson, 'folder' | 'worktree'>
