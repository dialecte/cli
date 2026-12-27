import type { LandingLot } from './landing-lot.types.ts'

/** The lot a case runs against, as its expected line reads it. */
export type Where = { name: string; main: string; worktree: string }

/** What the guard answers when it refuses. */
export type Refusal = { exitCode: number; output: string }

export type PlaceRow = {
	title: string
	argv: (name: string) => string[]
	cwdOf: (lot: LandingLot) => string
	expected: (where: Where) => Refusal | undefined
}
