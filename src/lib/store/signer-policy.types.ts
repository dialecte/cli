import type { SIGNER_POLICY } from './signer-policy.constants.ts'

/** What a verb form asks of its `--by`. */
export type SignerPolicy =
	| 'person'
	| 'person-or-orchestrator'
	| 'person-orchestrator-or-independent'
	| 'any'

/** One verb form that takes `--by`: a key of the policy table. */
export type SignerForm = keyof typeof SIGNER_POLICY

/** What the validator reads: the form, the signer and where the verb runs. */
export type SignerRefusalParams = {
	form: SignerForm
	by: string
	/** Where the verb runs (the place rule of the forms that have a lot). */
	cwd?: string
	/** The repository whose forbidden words apply, for a form with no lot. */
	root?: string
	/** The words the refusals start with, when they are not the form's id. */
	verb?: string
	/** The lot the verb signs for, when it has one. */
	lotFolder?: string
	/** The line a refused session hands a person; left out, the refusal names none. */
	line?: SignerLine
}

/** The verb's line as typed: its words after `dialecte`, where it ran, and the lot it signs for. */
export type SignerLine = {
	words: readonly string[]
	cwd: string
	lotFolder?: string
	/** The repository whose main checkout the line starts in, when not the cwd's. */
	root?: string
	/** The path the typed operand stands for, when the word is no path (a hand-over named by its store entry). */
	operand?: string
}

/** A word the verb reads as a path from where it runs: always (`path`), or only when it looks like one (`lot`). */
export type SignerPathKind = 'path' | 'lot'

/** The path operands of a verb: its first word after the verb, and the options whose value is a path. */
export type SignerPathOperands = {
	positional?: SignerPathKind
	options?: Readonly<Record<string, SignerPathKind>>
}

/** One way a command line reads as a form: the flag on the line, or the word at its place after the command. */
export type SignerFormRead = {
	form: SignerForm
	flag?: string
	word?: string
	position?: number
}
