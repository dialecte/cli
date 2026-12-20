/** The 1-based line of an offset in a text. */
export function lineAt(params: { text: string; offset: number }): number {
	return params.text.slice(0, params.offset).split('\n').length
}
