/** A template with every `{name}` replaced by its value; a name with no value stays as written. */
export function filledOf(params: {
	template: string
	values: Readonly<Record<string, string | number>>
}): string {
	const { template, values } = params
	return template.replace(/\{(\w+)\}/gu, function valueOf(whole, name: string) {
		const value = values[name]
		return value === undefined ? whole : String(value)
	})
}
