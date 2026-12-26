/** One change whose one case the base cannot run, and the evidence lines the revision prints. */
export type CannotRunChange = {
	committed: Record<string, string>
	written: Record<string, string>
	/** By evidence line, in the order printed: the reading file, the names or keys and the target. */
	evidence: { file: string; names: string; target: string }[]
}
