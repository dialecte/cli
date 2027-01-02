/** Which list a gate run ran: the fast one, or the full one (a release run counts as full). */
export type GateRunKind = 'fast' | 'full'

/** A gate run as an entry names it: the package it ran in (its path from the repository top), its tree and its kind. */
export type GateRunKey = { package: string; stateHash: string; kind: GateRunKind }

/** The state of an entry: the step that failed, or a run with no result, with the step it left out when that is why. */
export type GateRunState =
	| { state: 'failed'; step: string }
	| { state: 'unfinished'; leftOut?: string }

/** What a run writes of itself besides its key: its number in the gate sequence, its time and its HEAD. */
export type GateRunFacts = { seq: number; at: string; head: string }

/** A gate run that did not pass, one per key. */
export type GateRunEntry = GateRunKey & GateRunState & GateRunFacts
