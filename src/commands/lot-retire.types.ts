import type { RETIRE_VERB, VOID_VERB } from './lot-retire-parts.constants.ts'
import type { RETIRE_LINES } from './lot-retire.constants.ts'

/** The words of a retirement without its signature options: the signer and the lot, both or neither. */
export type RetireWords =
	| { words: string[]; by: string; lot: string }
	| { words: string[]; by: undefined }

/** Which retirement runs: of a case that left its file (`gone`), or of one still listed (`voided`). */
export type RetireMode = typeof RETIRE_VERB | typeof VOID_VERB

/** The texts both modes hold; each adds its own line for the case's listed-ness. */
export type RetireModeLines = Record<keyof Omit<typeof RETIRE_LINES.voided, 'notListed'>, string>
