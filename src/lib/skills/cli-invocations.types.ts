import type { CommandSurface, RenamedWords } from '../command-map/command-map.types.ts'

/** What a cli accepts: its commands with their verbs and flags, and its renamed forms. */
export type CliSurface = {
	commands: CommandSurface[]
	renamed: RenamedWords[]
}

/** A station as the lists file declares it: what the stations page states about it. */
export type DeclaredStation = { name: string; tier: string; access: string }

/** The lists file of a change of the cli: its surface and its stations. */
export type DeclaredSurface = CliSurface & { stations: DeclaredStation[] }

/** The answer of `readCliSurface`: the surface, or why the invocations cannot be checked. */
export type CliSurfaceAnswer = { surface: CliSurface } | { unavailable: string }

export type CheckCliInvocationsParams = {
	/** Path shown in findings. */
	file: string
	markdown: string
	surface: CliSurface
	/** The tokens of the page's `<!-- dialecte-skills ignore: ... -->`. */
	ignored: ReadonlySet<string>
}

/** What `citedInvocationsOf` reads: the page, and the surface whose commands an untagged fence line must name. */
export type CitedInvocationsParams = {
	markdown: string
	/** Without one, every `dialecte <word>` line of an untagged fence counts. */
	surface?: CliSurface
}

/** A piece of code read for invocations: one inline code span, or one fenced line (with its continuations). */
export type CodePiece = { text: string; line: number }

/** A word of a piece of code, at its page line; a quoted word is never checked. */
export type CodeWord = { kind: 'word'; text: string; line: number; quoted: boolean }

/** A shell operator or a comment start: it ends the invocation before it. */
export type CodeOperator = { kind: 'operator'; text: string; line: number }

export type CodeToken = CodeWord | CodeOperator

/** What one invocation is checked with: its words after `dialecte`, the page's surface and ignore tokens. */
export type InvocationContext = {
	file: string
	words: CodeWord[]
	surface: CliSurface
	ignored: ReadonlySet<string>
}

/** The word the tokenizer is reading: its characters so far, and whether it holds a quoted string. */
export type PendingWord = { text: string; quoted: boolean }

/** What opens a group a `|` inside is no pipe of: a placeholder, an option group, a flag group. */
export type GroupOpener = '<' | '[' | '('

/** How many groups of each kind are open at the tokenizer's position. */
export type GroupDepths = Record<GroupOpener, number>
