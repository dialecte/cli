import type { LotStatusJson } from '../../../src/factory/json-schema/generated/lot-status.schema.generated.ts'
import type { CliProcessRun } from '../../forged-cli-run.types.ts'
import type { World } from './create-world.types.ts'

/** Who does the work of the walk: what a lane and its agents bring to the cli's lines. */
export type WalkAgent = {
	/** Fills `<who>` of a person's line. */
	person: string
	/** Fills `<a|b>`; it must be one of the words offered. */
	verdict: string
	/** The message of the commit made before a landing. */
	commitMessage: string
	/** The work of a station just started; `step` is null for a station of the whole lot. */
	work(params: { station: string; step: number | null; worktree: string }): void
}

/** One cli call: the arguments after `dialecte`, in `cwd`. */
export type RunCli = (params: { argv: string[]; cwd: string }) => Promise<CliProcessRun>

/** A line of `next` that was run: the position it was run at, its command words and its exit. */
export type PlayedTurn = {
	state: string
	kind: string
	station: string | null
	step: number | null
	/** The command words, no id and no flag: `lot station start`, `tdd red`. */
	verb: string
	exit: number | null
}

/** A walk played to the end. A walk that fails throws an `Error` that carries `turns`, those run so far. */
export type PlayedWalk = {
	lot: string
	turns: PlayedTurn[]
}

export type PlayWalkParams = {
	world: World
	agent: WalkAgent
	run: RunCli
}

/** What the player reads of `lot start --json`. */
export type StartedLot = { lot: string; worktree: string }

/** What the player reads of `lot status --json`. */
export type WalkPosition = Pick<LotStatusJson, 'state' | 'next' | 'station'>
