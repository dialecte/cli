import type { NotEmptied } from './archived-declarations.types.ts'

/** What a move answered, as the emptying rows read it: its throw, else each lot file's failure and not-emptied arm. */
export type MoveAnswer = {
	thrown: string | undefined
	failures: (string | undefined)[]
	notEmptied: (NotEmptied | undefined)[]
}
