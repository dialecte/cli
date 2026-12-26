import type { LotStateInput } from './store.types.ts'

/** The moment the check runs at: a station end (the ending station named) or the commit hook. */
export type FrozenEditMoment = { moment: 'end'; station: string } | { moment: 'commit' }

/** The call of `frozenEditRefusal`: the lot's records and folder, the verb that prints the lines, and the moment. */
export type FrozenEditParams = {
	input: LotStateInput
	lotFolder: string
	verb: string
} & FrozenEditMoment

/** A test-code file the refusal lists: the state its freeze had at the last end, and its path. */
export type FrozenEditFile = { state: 'frozen' | 'open'; file: string }

/** The refusal: its lines, and why: frozen test code edited, or a package.json that cannot be read (the edits not known). */
export type FrozenEditRefusal = { kind: 'edited' | 'unread'; lines: string[] }
