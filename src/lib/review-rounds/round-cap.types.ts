import type { StationVerdict } from '../store/next-station.types.ts'

/**
 * What asks for a review round (A4): a round station starting (`reviewer`, `fixer`, `adjudicator`,
 * `independent-reviewer`) or a finding written in a round (`finding`).
 */
export type RoundAsker = 'reviewer' | 'fixer' | 'adjudicator' | 'independent-reviewer' | 'finding'

/** The question `roundRefusal` answers: may `station` take `round` (undefined: none given) in the lot folder `folder`? */
export type RoundRefusalParams = {
	folder: string
	station: RoundAsker
	round: number | undefined
}

/** The whole refusal line, its verb first (`lot station: ...`, `lot finding: ...`); undefined when the round is allowed. */
export type RoundRefusal = string | undefined

/** One station end of a lot's events, in file order: its station, round (its start's when it names none), verdict, exit, time. */
export type RoundEnd = {
	station: string
	round: number | undefined
	verdict: StationVerdict | undefined
	exit: number | undefined
	at: string
}

/** A station start no end follows. */
export type OpenRoundStart = { station: string; at: string }

/** The review rounds' story of a lot folder: its station ends in order, its open starts, its snapshot rounds. */
export type RoundStory = {
	ends: RoundEnd[]
	open: OpenRoundStart[]
	snapshots: number[]
}

/**
 * The rounds that verified something in a lot folder (A5): its snapshot rounds, the last of them (0 without one) and
 * the number of independent rounds above it.
 */
export type VerifiedRounds = { snapshots: number[]; last: number; independent: number }
