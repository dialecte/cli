/** The `unaccounted` key of `tdd status --json`, undefined when the key is absent. */
export function unaccountedOf(output: string): unknown {
	return (JSON.parse(output) as { unaccounted?: unknown }).unaccounted
}
