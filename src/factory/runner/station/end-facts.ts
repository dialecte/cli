import { END_FACT_FLAGS } from './end-facts.constants.ts'

import type { EndWordGroup, KeptEndWords } from './run-ending.types.ts'
import type { RunnerDeps } from './station-run.types.ts'

/** The words as groups, each optional fact apart with its values. */
function groupsOf(params: { words: readonly string[] }): EndWordGroup[] {
	const groups: EndWordGroup[] = []
	let index = 0
	while (index < params.words.length) {
		const flag = params.words[index] ?? ''
		const fact = Object.hasOwn(END_FACT_FLAGS, flag) ? END_FACT_FLAGS[flag] : undefined
		const length = fact === undefined ? 1 : fact.values + 1
		const words = params.words.slice(index, index + length)
		groups.push({ words, ...(fact !== undefined && { fact: fact.name }) })
		index += length
	}
	return groups
}

/**
 * The words of an end without the reported facts the station verb refuses, so the end is written and keeps the rest.
 * Each fact is judged alone beside the words that are no fact, by the verb's own rules.
 */
export function keptEndWordsOf(params: {
	words: readonly string[]
	cwd: string
	deps: RunnerDeps
}): KeptEndWords {
	const { words, cwd, deps } = params
	const groups = groupsOf({ words })
	const base = groups.flatMap((group) => (group.fact === undefined ? group.words : []))
	const baseFaults = deps.stationFaults({ cwd, words: base }).length
	const refused = new Set(
		groups.filter(function isRefused(group) {
			if (group.fact === undefined) return false
			return deps.stationFaults({ cwd, words: [...base, ...group.words] }).length > baseFaults
		}),
	)
	return {
		words: groups.flatMap((group) => (refused.has(group) ? [] : group.words)),
		leftOut: Array.from(refused, (group) => group.fact ?? ''),
	}
}
