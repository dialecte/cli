import { readGitConfig } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
/** Plan tags and standard citations in committed text, found line by line. */
import { readPackageJson } from '../package-json.ts'
import { readProfile } from '../profile/profile.ts'
import {
	CONSUMER_NAME_LABEL,
	CONSUMER_NAMES_KEY,
	GENERIC_REFERENCE_PATTERNS,
	REFERENCE_FREE_EXTENSIONS,
	REFERENCE_PATTERN_INVALID,
} from './committed-text.constants.ts'
import {
	ForbiddenWordsListError,
	forbiddenWordPatterns,
	readForbiddenWords,
	wholeWordsPatternOf,
} from './forbidden-words.ts'

import type { MachineLists, ReferenceMatch, ReferencePattern } from './committed-text.types.ts'

export function findReferences(params: {
	text: string
	patterns: readonly ReferencePattern[]
}): ReferenceMatch[] {
	const expressions = params.patterns.map((pattern) => ({
		label: pattern.label,
		expression: expressionOf(pattern),
		leadingBoundary: pattern.leadingBoundary ?? false,
	}))
	const matches: ReferenceMatch[] = []
	for (const [index, line] of params.text.split(/\r?\n/).entries())
		for (const { label, expression, leadingBoundary } of expressions)
			for (const match of line.matchAll(expression)) {
				// the boundary character before the reference is not part of it
				const skipped = leadingBoundary ? (match[1]?.length ?? 0) : 0
				matches.push({
					line: index + 1,
					column: match.index + skipped + 1,
					text: match[0].slice(skipped),
					label,
				})
			}
	return matches.sort((left, right) => left.line - right.line || left.column - right.column)
}

/**
 * The pattern's expression. A declared one that does not compile throws naming its setting and entry, never its value
 * (no `cause`: it would quote it).
 */
function expressionOf(pattern: ReferencePattern): RegExp {
	const flags = `g${pattern.ignoreCase ? 'i' : ''}${pattern.unicode ? 'u' : ''}`
	try {
		return new RegExp(pattern.source, flags)
	} catch (error) {
		if (pattern.setting === undefined) throw error
		throw new SyntaxError(
			fillMessage({ template: REFERENCE_PATTERN_INVALID, values: { setting: pattern.setting } }),
		)
	}
}

/**
 * Every pattern a package's committed text may not hold (`readListedPatterns`), and for a contributor the words of
 * its machine's forbidden list (`readForbiddenWords`: a list file that cannot be read throws).
 */
export function readReferencePatterns(root: string): ReferencePattern[] {
	const patterns = readListedPatterns(root)
	if (readProfile(root) !== 'contributor') return patterns
	return [...patterns, ...forbiddenWordPatterns(readForbiddenWords({ root }))]
}

/**
 * The generic patterns a package's committed text may not hold, then those it declares
 * (`"dialecte": { "referencePatterns" }`), then a contributor's consumer names; never the forbidden words (read
 * apart: `readReferencePatterns`). A consumer allows every tag; a contributor allows only those it lists
 * (`"dialecte": { "allowReferences" }`). Allowing a pattern that is not allowable (a citation of a standard) throws,
 * in either profile.
 */
export function readListedPatterns(root: string): ReferencePattern[] {
	return listedPatternsOf({ root, contributor: readProfile(root) === 'contributor' })
}

/** `readListedPatterns` for a caller that has read the profile already (once per run). */
export function listedPatternsOf(params: {
	root: string
	contributor: boolean
}): ReferencePattern[] {
	const { root, contributor } = params
	const packageJson = readPackageJson(root)
	const declared = packageJson.dialecte?.referencePatterns ?? []
	const allowed = packageJson.dialecte?.allowReferences ?? []
	if (!Array.isArray(allowed) || allowed.some((label) => typeof label !== 'string'))
		throw new Error('dialecte.allowReferences: a list of labels, such as ["ticket number"]')
	const allowable = GENERIC_REFERENCE_PATTERNS.filter((pattern) => pattern.allowable).map(
		(pattern) => pattern.label,
	)
	const refused = allowed.flatMap((label, index) =>
		allowable.includes(label) ? [] : [`entry #${index}`],
	)
	if (refused.length)
		throw new Error(
			`dialecte.allowReferences, ${refused.join(', ')} can never be allowed (only a tag can); allowable: ${allowable.join(', ')}`,
		)
	const excluded = contributor ? allowed : allowable
	return [
		...GENERIC_REFERENCE_PATTERNS.filter((pattern) => !excluded.includes(pattern.label)),
		...declared.map((source, index) => ({
			label: `reference declared by ${packageJson.name ?? 'the package'}`,
			source,
			setting: `dialecte.referencePatterns, entry #${index}`,
		})),
		...(contributor ? consumerNamePatterns(root) : []),
	]
}

/**
 * The names of the tools that consume the package, which its committed text never names, as private patterns: read
 * from the machine's git config (`git config --global dialecte.consumerNames "<name>, <name>"`), so the names
 * themselves are never committed. Read apart from the other listed patterns (which can refuse a bad
 * `allowReferences`), and the caller judges the profile: only a contributor has any. Whole words, case kept; none when
 * the key is unset.
 */
export function consumerNamePatterns(root: string): ReferencePattern[] {
	const names = readConsumerNames(root)
	if (names.length === 0) return []
	return [{ label: CONSUMER_NAME_LABEL, ...wholeWordsPatternOf({ words: names }), private: true }]
}

/** The consumer names of the machine's git config, trimmed, empty entries dropped; none when the key is unset. */
function readConsumerNames(root: string): string[] {
	return (readGitConfig({ root, key: CONSUMER_NAMES_KEY }) ?? '')
		.split(',')
		.map((name) => name.trim())
		.filter(Boolean)
}

/**
 * What a contributor's rules check reads from its machine besides the tree, as a reuse key holds it: its consumer
 * names and forbidden words (`unreadable` and the file for a list file that cannot be read); undefined for a
 * consumer and for a contributor with neither list, so a key without a list stays the one it was.
 */
export function readMachineLists(root: string): MachineLists | undefined {
	if (readProfile(root) !== 'contributor') return undefined
	const consumerNames = readConsumerNames(root)
	let forbiddenWords: MachineLists['forbiddenWords']
	try {
		forbiddenWords = readForbiddenWords({ root })
	} catch (error) {
		if (!(error instanceof ForbiddenWordsListError)) throw error
		forbiddenWords = { unreadable: error.file }
	}
	const none = consumerNames.length === 0 && Array.isArray(forbiddenWords) && !forbiddenWords.length
	return none ? undefined : { consumerNames, forbiddenWords }
}

/** Whether references are looked for in the file: not in style and image files, where a `#` number is a colour. */
export function isReferenceChecked(file: string): boolean {
	const extension = file.split('.').at(-1)?.toLowerCase() ?? ''
	return !REFERENCE_FREE_EXTENSIONS.includes(extension)
}
