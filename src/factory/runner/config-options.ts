import { isRecord } from '../../lib/knowledge/ask/read-report-fields.ts'

import type { ConfigLookup, ConfigOption } from './open-session.types.ts'

/** The select options an answer's `configOptions` holds; anything else in it is left out. */
export function configOptionsOf(params: { answer: unknown }): readonly ConfigOption[] {
	const { answer } = params
	const listed = isRecord(answer) && Array.isArray(answer.configOptions) ? answer.configOptions : []
	return listed.flatMap(function optionOf(option: unknown): ConfigOption[] {
		if (!isRecord(option) || typeof option.id !== 'string') return []
		if (typeof option.currentValue !== 'string' || !Array.isArray(option.options)) return []
		const values = option.options.flatMap(function valueOf(choice: unknown) {
			return isRecord(choice) && typeof choice.value === 'string' ? [choice.value] : []
		})
		const category = typeof option.category === 'string' ? { category: option.category } : {}
		return [{ id: option.id, ...category, currentValue: option.currentValue, values }]
	})
}

/** The option of that id, or of that ACP category when `by` is `category`, if the session offers it. */
export function configOptionOf(params: {
	options: readonly ConfigOption[]
	id: string
	by?: ConfigLookup
}): ConfigOption | undefined {
	const { options, id, by = 'id' } = params
	return options.find(function isIt(option) {
		return option[by] === id
	})
}
