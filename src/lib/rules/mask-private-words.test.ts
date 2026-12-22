/**
 * The masker of a person's private lists: every match of a private pattern becomes the mask, whatever the case,
 * whatever the script; the rules check and the quality result of a run are masked as a whole, and withheld while the
 * forbidden words list cannot be read.
 */
import { createScratchRepository, git, isolateGitConfig } from '../../../test/scratch-repository.ts'
import { readListedPatterns } from './committed-text.ts'
import { forbiddenWordPatterns } from './forbidden-words.ts'
import { maskedRulesCheck, maskPrivateWords, privateMaskerOf } from './mask-private-words.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RulesCheck } from './check-rules.types.ts'
import type { ReferencePattern } from './committed-text.types.ts'

/** A pattern of the generic kind (no private list): never masked. */
const GENERIC_PATTERNS: ReferencePattern[] = [{ label: 'generic reference', source: 'qzgeneric1' }]

afterEach(() => vi.unstubAllEnvs())

describe('maskPrivateWords', () => {
	const testCases: {
		name: string
		patterns: () => ReferencePattern[]
		text: string
		expected: string
	}[] = [
		{
			name: 'several words, a capital, an accent, a longer word, a regular expression character → each lone word masked whatever its case, the others kept',
			patterns: () => forbiddenWordPatterns(['qzalpha1', 'qzÉbeta1', 'qz.dot12']),
			text: 'a QZALPHA1, b qzébeta1 c qzalpha1s qz.dot12 qzxdot12',
			expected: 'a (private), b (private) c qzalpha1s (private) qzxdot12',
		},
		{
			name: 'a phrase entry holding a shorter entry → the phrase masked as one',
			patterns: () => forbiddenWordPatterns(['qzab', 'qzab qzcd']),
			text: 'x qzab qzcd y',
			expected: 'x (private) y',
		},
		{
			name: 'a list word that is a word of the mask → the mask itself stays whole, the word masked once',
			patterns: () => forbiddenWordPatterns(['private']),
			text: '(private) x private',
			expected: '((private)) x (private)',
		},
		{
			name: 'a generic pattern beside a private one → the generic match kept',
			patterns: () => [...GENERIC_PATTERNS, ...forbiddenWordPatterns(['qzalpha1'])],
			text: 'see qzgeneric1, for qzalpha1',
			expected: 'see qzgeneric1, for (private)',
		},
		{
			name: 'a private word that is also a word of the message → masked too',
			patterns: () => forbiddenWordPatterns(['say']),
			text: 'say the behaviour',
			expected: '(private) the behaviour',
		},
	]

	it.each(testCases)('$name', ({ patterns, text, expected }) => {
		expect(maskPrivateWords({ text, masker: privateMaskerOf({ patterns: patterns() }) })).toBe(
			expected,
		)
	})

	const spanCases: { name: string; sources: string[]; text: string; expected: string }[] = [
		{
			name: 'two private matches that partly overlap → one mask over the union, no character left',
			sources: ['qzab', 'abyx'],
			text: 'x qzabyx z',
			expected: 'x (private) z',
		},
		{
			name: 'a private match inside another → one mask',
			sources: ['qzabcdyx', 'abcd'],
			text: 'x qzabcdyx z',
			expected: 'x (private) z',
		},
		{
			name: 'two private matches that touch → one mask over both',
			sources: ['qzab', 'cdyx'],
			text: 'x qzabcdyx z',
			expected: 'x (private) z',
		},
		{
			name: 'two private matches one space apart → two masks, the space kept',
			sources: ['qzab', 'cdyx'],
			text: 'x qzab cdyx z',
			expected: 'x (private) (private) z',
		},
		{
			name: 'three private matches chained by overlaps and a touch → one mask over the chain',
			sources: ['qzab', 'abcd', 'cdyx'],
			text: 'x qzabcdyx z',
			expected: 'x (private) z',
		},
	]

	it.each(spanCases)('$name', ({ sources, text, expected }) => {
		const patterns = sources.map((source): ReferencePattern => ({
			label: 'private span',
			source,
			private: true,
		}))

		expect(maskPrivateWords({ text, masker: privateMaskerOf({ patterns }) })).toBe(expected)
	})

	it('a name of one private list that starts a phrase of another → the whole phrase masked once, whichever list comes first', () => {
		const name = forbiddenWordPatterns(['qzacme12'])
		const phrase = forbiddenWordPatterns(['qzacme12 qztools1'])

		expect({
			nameFirst: maskPrivateWords({
				text: 'x qzacme12 qztools1 y',
				masker: privateMaskerOf({ patterns: [...name, ...phrase] }),
			}),
			phraseFirst: maskPrivateWords({
				text: 'x qzacme12 qztools1 y',
				masker: privateMaskerOf({ patterns: [...phrase, ...name] }),
			}),
		}).toEqual({ nameFirst: 'x (private) y', phraseFirst: 'x (private) y' })
	})
})

describe('the private masker of a contributor and of a consumer', () => {
	/** A package of `profile` whose git config names the consumer `Qzacme12`. */
	function packageNaming(profile: 'contributor' | 'consumer'): string {
		isolateGitConfig()
		const root = createScratchRepository({
			'package.json': `${JSON.stringify({ name: '@dialecte/demo', dialecte: { profile } })}\n`,
		})
		git({ root, args: ['config', 'dialecte.consumerNames', 'Qzacme12'] })
		return root
	}

	it('a contributor with a consumer name → the name masked whatever its case', () => {
		const root = packageNaming('contributor')

		const masker = privateMaskerOf({ patterns: readListedPatterns(root) })

		expect(maskPrivateWords({ text: 'for Qzacme12 and QZACME12.', masker })).toBe(
			'for (private) and (private).',
		)
	})

	it('a contributor with a consumer name and a forbidden word, a consumer with none → both masked, none', () => {
		const contributor = packageNaming('contributor')
		const consumer = packageNaming('consumer')

		const masker = privateMaskerOf({
			patterns: [...readListedPatterns(contributor), ...forbiddenWordPatterns(['qzalpha1'])],
		})

		expect({
			contributor: maskPrivateWords({ text: 'for Qzacme12, qzalpha1', masker }),
			consumer: maskPrivateWords({
				text: 'for Qzacme12',
				masker: privateMaskerOf({ patterns: readListedPatterns(consumer) }),
			}),
		}).toEqual({ contributor: 'for (private), (private)', consumer: 'for Qzacme12' })
	})
})

/** A run that found a forbidden word in a file, with a quality result naming `qzalpha1` in every name field. */
const NAMING_CHECK: RulesCheck = {
	files: ['src/a.ts'],
	errors: 1,
	warnings: 0,
	findings: [
		{
			file: 'src/a.ts',
			line: 2,
			column: 13,
			rule: 'committed-text-reference',
			severity: 'error',
			message: 'forbidden word `qzalpha1`: say the behaviour, keep tags and citations in the plan',
		},
	],
	qualityNotes: ['public API: qzalpha1 removed: still named by doc/a.md'],
	quality: {
		base: { commit: 'a'.repeat(40), source: 'lot' },
		examined: ['src/a.ts'],
		duplicates: [
			{
				file: 'src/a.ts',
				line: 4,
				name: 'qzalpha1',
				signal: 'reads',
				existing: { file: 'src/b.ts', line: 7, name: 'qzalpha1' },
				element: 'qzalpha1',
				attributes: ['qzalpha1', 'id'],
			},
		],
		sharedExports: [],
		publicApi: {
			kind: 'compared',
			indexChanged: true,
			entries: [{ path: 'qzalpha1', change: 'added', declaredAt: 'src/index.ts:1' }],
		},
		docs: [],
		aliasesChanged: false,
	},
}

describe('maskedRulesCheck', () => {
	it('a finding, a quality note, a duplicate and a public entry naming a private word → each masked, the locations kept', () => {
		const masked = maskedRulesCheck({
			check: NAMING_CHECK,
			masker: privateMaskerOf({ patterns: forbiddenWordPatterns(['qzalpha1']) }),
		})

		expect(masked).toEqual({
			files: ['src/a.ts'],
			errors: 1,
			warnings: 0,
			findings: [
				{
					file: 'src/a.ts',
					line: 2,
					column: 13,
					rule: 'committed-text-reference',
					severity: 'error',
					message:
						'forbidden word `(private)`: say the behaviour, keep tags and citations in the plan',
				},
			],
			qualityNotes: ['public API: (private) removed: still named by doc/a.md'],
			quality: {
				base: { commit: 'a'.repeat(40), source: 'lot' },
				examined: ['src/a.ts'],
				duplicates: [
					{
						file: 'src/a.ts',
						line: 4,
						name: '(private)',
						signal: 'reads',
						existing: { file: 'src/b.ts', line: 7, name: '(private)' },
						element: '(private)',
						attributes: ['(private)', 'id'],
					},
				],
				sharedExports: [],
				publicApi: {
					kind: 'compared',
					indexChanged: true,
					entries: [{ path: '(private)', change: 'added', declaredAt: 'src/index.ts:1' }],
				},
				docs: [],
				aliasesChanged: false,
			},
		})
	})

	it('withheld, a check with an unreadable-file finding and a class finding → the unreadable-file message kept, the class message withheld, no quality', () => {
		const check: RulesCheck = {
			...NAMING_CHECK,
			errors: 2,
			findings: [
				{
					file: '/home/dialecte/forbidden-words',
					line: 1,
					column: 1,
					rule: 'unreadable-file',
					severity: 'error',
					message: 'the forbidden words list /home/dialecte/forbidden-words cannot be read: EISDIR',
				},
				{
					file: 'src/c.ts',
					line: 1,
					column: 14,
					rule: 'class',
					severity: 'error',
					message: 'class `qzalpha1` is no public facade nor store',
				},
			],
		}

		const masked = maskedRulesCheck({
			check,
			masker: privateMaskerOf({ patterns: forbiddenWordPatterns(['qzalpha1']) }),
			withheld: true,
		})

		expect(masked).toEqual({
			files: ['src/a.ts'],
			errors: 2,
			warnings: 0,
			findings: [
				{
					file: '/home/dialecte/forbidden-words',
					line: 1,
					column: 1,
					rule: 'unreadable-file',
					severity: 'error',
					message: 'the forbidden words list /home/dialecte/forbidden-words cannot be read: EISDIR',
				},
				{
					file: 'src/c.ts',
					line: 1,
					column: 14,
					rule: 'class',
					severity: 'error',
					message: 'message withheld: the forbidden words list cannot be read',
				},
			],
		})
	})
})
