/**
 * The one masker of a person's private lists (the forbidden words, the consumer names): every text the cli builds
 * from a match or a scanned name is passed through it where it leaves the engine.
 */
import { PRIVATE_WORD_MASK, RULE_TEXT_WITHHELD } from './mask-private-words.constants.ts'

import type { QualityResult, RecordedQuality } from '../quality/quality.types.ts'
import type { RuleFinding } from './check-code-rules.types.ts'
import type { RulesCheck } from './check-rules.types.ts'
import type { ReferencePattern } from './committed-text.types.ts'
import type { PrivateMasker } from './mask-private-words.types.ts'

/**
 * The masker of `patterns`: their private ones, each compiled once for every boundary of a run.
 *
 * @intent build the masker of a run once, where its patterns are known
 */
export function privateMaskerOf(params: { patterns: readonly ReferencePattern[] }): PrivateMasker {
	return {
		regexes: params.patterns
			.filter((pattern) => pattern.private)
			.map((pattern) => new RegExp(pattern.source, pattern.unicode ? 'giu' : 'gi')),
	}
}

/**
 * `text` with every match of a private pattern replaced by the mask; the other patterns are ignored. Matches that
 * overlap or touch, whatever their patterns, are masked as one (a name that starts a phrase of another list masks the
 * whole phrase), so no character of a word is left next to a mask.
 *
 * @intent keep a word of a private list out of any printed or recorded text
 */
export function maskPrivateWords(params: { text: string; masker: PrivateMasker }): string {
	const { text } = params
	if (!text) return text
	const spans = params.masker.regexes.flatMap((regex) =>
		[...text.matchAll(regex)]
			.filter((match) => match[0] !== '')
			.map((match) => ({ start: match.index, end: match.index + match[0].length })),
	)
	if (spans.length === 0) return text
	spans.sort((first, second) => first.start - second.start)
	let masked = ''
	let cursor = 0
	let union = { ...spans[0] }
	for (const span of spans.slice(1)) {
		if (span.start <= union.end) {
			union.end = Math.max(union.end, span.end)
			continue
		}
		masked += text.slice(cursor, union.start) + PRIVATE_WORD_MASK
		cursor = union.end
		union = { ...span }
	}
	return masked + text.slice(cursor, union.start) + PRIVATE_WORD_MASK + text.slice(union.end)
}

/**
 * `check` with every text that can hold a name masked; once `withheld` (the forbidden words list cannot be read)
 * every finding but the unreadable-file one is withheld, and the quality texts are left out.
 *
 * @intent keep a word of a private list out of a rules run's findings, notes and quality result
 */
export function maskedRulesCheck(params: {
	check: RulesCheck
	masker: PrivateMasker
	withheld?: boolean
}): RulesCheck {
	const { check, masker } = params
	function maskOf(text: string): string {
		return maskPrivateWords({ text, masker })
	}
	const findings = check.findings.map((finding) =>
		maskedFinding({ finding, maskOf, withheld: params.withheld }),
	)
	if (params.withheld) {
		const { qualityNotes: _notes, quality: _quality, ...rest } = check
		return { ...rest, findings }
	}
	return {
		...check,
		findings,
		...(check.qualityNotes && { qualityNotes: check.qualityNotes.map(maskOf) }),
		...(check.quality && { quality: maskedQualityNames({ quality: check.quality, masker }) }),
	}
}

/**
 * `quality` with every name field masked (a duplicate's names, element and attributes, a shared export's name, a
 * docs route, a public entry's path); the locations are kept.
 *
 * @intent keep a name of a private list out of the quality result and its record
 */
export function maskedQualityNames<Quality extends QualityResult | RecordedQuality>(params: {
	quality: Quality
	masker: PrivateMasker
}): Quality {
	const { quality, masker } = params
	function maskOf(text: string): string {
		return maskPrivateWords({ text, masker })
	}
	return {
		...quality,
		duplicates: quality.duplicates.map((duplicate) => ({
			...duplicate,
			name: maskOf(duplicate.name),
			existing: { ...duplicate.existing, name: maskOf(duplicate.existing.name) },
			...(duplicate.element !== undefined && { element: maskOf(duplicate.element) }),
			...(duplicate.attributes && { attributes: duplicate.attributes.map(maskOf) }),
		})),
		sharedExports: quality.sharedExports.map((change) => ({
			...change,
			name: maskOf(change.name),
		})),
		docs: quality.docs.map((entry) => ({ ...entry, route: maskOf(entry.route) })),
		publicApi:
			quality.publicApi.kind === 'compared'
				? {
						...quality.publicApi,
						entries: quality.publicApi.entries.map((entry) => ({
							...entry,
							path: maskOf(entry.path),
						})),
					}
				: quality.publicApi,
	}
}

/** `finding` with its message masked; withheld, every message but an unreadable-file one is the withheld text. */
function maskedFinding(params: {
	finding: RuleFinding
	maskOf: (text: string) => string
	withheld: boolean | undefined
}): RuleFinding {
	const { finding } = params
	if (params.withheld && finding.rule !== 'unreadable-file')
		return { ...finding, message: RULE_TEXT_WITHHELD }
	return { ...finding, message: params.maskOf(finding.message) }
}
