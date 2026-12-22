/**
 * The one masker of a person's private lists (the forbidden words, the consumer names): every text the cli builds
 * from a match or a scanned name is passed through it where it leaves the engine.
 */
import { PRIVATE_WORD_MASK, RULE_TEXT_WITHHELD } from './mask-private-words.constants.ts'

import type { QualityResult, RecordedQuality } from '../quality/quality.types.ts'
import type { RuleFinding } from './check-code-rules.types.ts'
import type { RulesCheck } from './check-rules.types.ts'
import type { ReferencePattern } from './committed-text.types.ts'

/**
 * `text` with every match of a private pattern replaced by the mask; the other patterns are ignored. Where private
 * matches overlap, the longest one wins (a name that starts a phrase of another list masks the whole phrase), whatever
 * the order of the patterns.
 *
 * @intent keep a word of a private list out of any printed or recorded text
 */
export function maskPrivateWords(params: {
	text: string
	patterns: readonly ReferencePattern[]
}): string {
	const spans = params.text
		? compiledPrivatePatterns(params.patterns).flatMap((regex) =>
				[...params.text.matchAll(regex)]
					.filter((match) => match[0] !== '')
					.map((match) => ({ start: match.index, end: match.index + match[0].length })),
			)
		: []
	if (spans.length === 0) return params.text
	// leftmost first, the longest first among those starting together; one pass, so a mask is never read as a word
	spans.sort((first, second) => first.start - second.start || second.end - first.end)
	let masked = ''
	let cursor = 0
	for (const span of spans) {
		if (span.start < cursor) continue
		masked += params.text.slice(cursor, span.start) + PRIVATE_WORD_MASK
		cursor = span.end
	}
	return masked + params.text.slice(cursor)
}

/** The compiled private patterns of a patterns array, read once per array. */
const compiledPatternsByArray = new WeakMap<readonly ReferencePattern[], RegExp[]>()

/** One global regular expression per private pattern, always whatever the case. */
function compiledPrivatePatterns(patterns: readonly ReferencePattern[]): RegExp[] {
	const known = compiledPatternsByArray.get(patterns)
	if (known) return known
	const compiled = patterns
		.filter((pattern) => pattern.private)
		.map((pattern) => new RegExp(pattern.source, pattern.unicode ? 'giu' : 'gi'))
	compiledPatternsByArray.set(patterns, compiled)
	return compiled
}

/**
 * `check` with every text that can hold a name masked; once `withheld` (the forbidden words list cannot be read)
 * every finding but the unreadable-file one is withheld, and the quality texts are left out.
 *
 * @intent keep a word of a private list out of a rules run's findings, notes and quality result
 */
export function maskedRulesCheck(params: {
	check: RulesCheck
	patterns: readonly ReferencePattern[]
	withheld?: boolean
}): RulesCheck {
	const { check, patterns } = params
	function maskOf(text: string): string {
		return maskPrivateWords({ text, patterns })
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
		...(check.quality && { quality: maskedQualityNames({ quality: check.quality, patterns }) }),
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
	patterns: readonly ReferencePattern[]
}): Quality {
	const { quality, patterns } = params
	function maskOf(text: string): string {
		return maskPrivateWords({ text, patterns })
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
