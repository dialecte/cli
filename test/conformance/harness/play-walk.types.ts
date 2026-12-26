import type { LotStatusJson } from '../../../src/factory/json-schema/generated/lot-status.schema.generated.ts'
import type { CliProcessRun } from '../../forged-cli-run.types.ts'
import type { CreatedWorld, World } from './create-world.types.ts'

/** Who does the work of the walk: what a lane and its agents bring to the cli's lines. */
export type WalkAgent = {
	/** Fills `<who>` of a person's line. */
	person: string
	/** Fills `<a|b>`; it must be one of the words offered. */
	verdict: string
	/** The message of the commit made before a landing. */
	commitMessage: string
	/** The work of a station just started; `step` is null for a station of the whole lot. */
	work(params: { station: string; step: number | null }): StationWork
}

/** What a station's work leaves, as data: whoever does the station writes it. */
export type StationWork = {
	/** Path in the worktree -> the whole text of the file. */
	files: Readonly<Record<string, string>>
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
	/** Who does the stations it takes in place of the hand; without one every station is done by hand. */
	front?: StationFront
}

/** Who does the stations of a walk in place of the player's hand. */
export type StationFront = {
	/** Whether it does this station; one it does not take is done by hand. */
	takes(params: { station: string }): boolean
	/** Called before each station it takes: readies its agent. */
	prepare(params: {
		station: string
		step: number | null
		work: StationWork
		verdict: string
	}): void
}

export type RunnerFrontParams = {
	world: CreatedWorld
	/** The stations it takes (default those the runner can run). */
	takes?: StationFront['takes']
}

/** What the player reads of `lot start --json`. */
export type StartedLot = { lot: string; worktree: string }

/** What the player reads of `lot status --json`. */
export type WalkPosition = Pick<LotStatusJson, 'state' | 'next' | 'station'>
