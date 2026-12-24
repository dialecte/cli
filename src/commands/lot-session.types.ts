/** The answer of `lot session <id> start --json` (`lot-session.schema.json`). */
export type LotSessionStartJson = {
	lot: string
	session: { at: string; hosts: readonly string[] }
	/** False when the same session was already started and nothing since: nothing was written. */
	written: boolean
	next: string
}
