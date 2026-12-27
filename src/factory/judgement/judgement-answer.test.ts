/** A judgement's answer: read from the agent's last message, held to its schema, then settled claim by claim. */
import { join } from 'node:path'

import { schemaFaultsOf } from '../json-schema/schema-faults.ts'
import {
	answerFaultsOf,
	answerReadOf,
	answerSchemaOf,
	claimOf,
	judgedFoldersOf,
	markedPartsOf,
	promptOf,
	settledOfClaims,
	sha256Of,
} from './__tests__/judgement-kit.ts'

import { describe, expect, it } from 'vitest'

import type { JsonSchema } from '../json-schema/json-schema.types.ts'
import type { Claim } from './__tests__/judgement-kit.ts'

const ANSWER = {
	claims: [
		claimOf({ at: 'src/a.ts:3' }),
		claimOf({ line: 2, result: 'differs', at: 'src/a.ts:9', note: 'it says `x`' }),
		claimOf({ line: 3, result: 'not-found', note: 'looked in src' }),
		claimOf({ line: 4, result: 'absent', note: 'looked in src' }),
	],
}
const EARLIER = { claims: [claimOf({ claim: 'an earlier draft' })] }

function fenced(value: unknown, language = 'json'): string {
	const body = typeof value === 'string' ? value : JSON.stringify(value, null, 2)
	return `\`\`\`${language}\n${body}\n\`\`\``
}

describe('judgementAnswerOf: JSON alone or in the last fenced block -> the answer', () => {
	it.each<{ name: string; text: string }>([
		{ name: 'the JSON alone', text: JSON.stringify(ANSWER) },
		{
			name: 'the JSON alone between blank lines',
			text: `\n\n${JSON.stringify(ANSWER, null, 2)}\n`,
		},
		{ name: 'a fenced json block alone', text: fenced(ANSWER) },
		{ name: 'prose around the block', text: `I read them.\n\n${fenced(ANSWER)}\n\nThat is all.` },
		{
			name: 'after an earlier json block -> the last one',
			text: `${fenced(EARLIER)}\n\nCorrected:\n\n${fenced(ANSWER)}`,
		},
		{
			name: 'after a block of another language -> the json one',
			text: `${fenced('const a = 1', 'ts')}\n\n${fenced(ANSWER)}`,
		},
		{
			name: 'before a block of another language -> the json one',
			text: `${fenced(ANSWER)}\n\n${fenced('const a = 1', 'ts')}`,
		},
	])('$name', ({ text }) => {
		expect(answerReadOf({ text })).toEqual({ answer: ANSWER })
	})
})

describe('judgementAnswerOf: no JSON -> one fault, in its own words', () => {
	it.each<{ name: string; text: string }>([
		{ name: 'prose only', text: 'Every claim holds.' },
		{ name: 'nothing at all', text: '' },
		{ name: 'a fenced block that does not parse', text: fenced('{ "claims": [') },
		{
			name: 'a last block that does not parse, after a sound one',
			text: `${fenced(ANSWER)}\n\n${fenced('{ nope }')}`,
		},
	])('$name', ({ text }) => {
		expect(answerFaultsOf({ text })).toEqual([
			expect.stringMatching(/^(?![\s\S]*(?:SyntaxError|Unexpected|position \d))[\s\S]*JSON/u),
		])
	})
})

describe('judgementAnswerOf: a fault no schema names -> its whole wording', () => {
	it.each<{ name: string; cut: boolean; fault: string }>([
		{
			name: 'a cut message',
			cut: true,
			fault:
				'the answer is too long and its start was lost: give a shorter one, with shorter claims and notes',
		},
		{
			name: 'no JSON',
			cut: false,
			fault: 'the answer holds no JSON that can be read: end with one fenced json block',
		},
	])('$name', ({ cut, fault }) => {
		expect(answerFaultsOf({ text: 'prose', cut })).toEqual([fault])
	})
})

function claimsText(...claims: unknown[]): string {
	return fenced({ claims })
}

describe('judgementAnswerOf: a broken schema or no claim -> a fault with its path', () => {
	it.each<{ name: string; text: string; path: string }>([
		{ name: 'no claim', text: claimsText(), path: '$.claims' },
		{ name: 'no claims key', text: fenced({}), path: '$.claims' },
		{ name: 'a list in place of the object', text: fenced([claimOf()]), path: '$' },
		{
			name: 'an unknown key beside the claims',
			text: fenced({ claims: [claimOf()], verdict: 'READY' }),
			path: '$.verdict',
		},
		...['line', 'claim', 'result', 'note'].map((key) => ({
			name: `a claim without ${key}`,
			text: claimsText({ ...claimOf(), [key]: undefined }),
			path: `$.claims[0].${key}`,
		})),
		{
			name: 'an unknown field in the second claim',
			text: claimsText(claimOf(), { ...claimOf(), severity: 'major' }),
			path: '$.claims[1].severity',
		},
		{
			name: 'an unknown result',
			text: claimsText({ ...claimOf(), result: 'unproven' }),
			path: '$.claims[0].result',
		},
		{
			name: 'a line that is no whole number',
			text: claimsText(claimOf({ line: 1.5 })),
			path: '$.claims[0].line',
		},
		{ name: 'line 0', text: claimsText(claimOf({ line: 0 })), path: '$.claims[0].line' },
		{
			name: 'a line given as text',
			text: claimsText({ ...claimOf(), line: '3' }),
			path: '$.claims[0].line',
		},
	])('$name', ({ text, path }) => {
		expect(answerFaultsOf({ text })).toEqual([expect.stringContaining(path)])
	})

	it('two broken claims -> one fault each', () => {
		const text = claimsText({ ...claimOf(), result: 'maybe' }, { ...claimOf(), extra: 1 })

		expect(answerFaultsOf({ text })).toEqual([
			expect.stringContaining('$.claims[0].result'),
			expect.stringContaining('$.claims[1].extra'),
		])
	})
})

describe('judgementAnswerOf: a cut message -> one fault asking for a shorter answer', () => {
	it.each<{ name: string; text: string }>([
		{ name: 'what is left still reads as an answer', text: fenced(ANSWER) },
		{ name: 'what is left is the end of a block', text: '"note": "x" } ] }\n```' },
	])('$name', ({ text }) => {
		expect(answerFaultsOf({ text, cut: true })).toEqual([expect.stringMatching(/shorter/iu)])
	})
})

/** The JSON example of the answer's form, as it stands after the judged file in a prompt. */
function formExampleOf(): { claims?: Record<string, unknown>[] } {
	const hash = sha256Of('the judged file')
	const prompt = promptOf({
		body: 'Judge this.\n{text}',
		subject: { name: 'DESIGN-A.md', hash, text: 'alpha line' },
		repository: '/work/tree',
	})
	const { after } = markedPartsOf({ prompt, hash })
	const block = /```json\n([\s\S]*?)\n```/u.exec(after)?.[1] ?? '{}'
	return JSON.parse(block) as { claims?: Record<string, unknown>[] }
}

/** The faults of a value against the shipped answer schema, or why it cannot be read. */
function schemaFaultsOfAnswer(value: unknown) {
	const schema = answerSchemaOf()
	if (typeof schema === 'string') return schema
	const shipped = schema as JsonSchema
	return schemaFaultsOf({
		value,
		schema: shipped,
		schemas: { 'judgement-answer.schema.json': shipped },
	})
}

describe("judgement-answer.schema.json and the answer's form in the prompt -> one shape", () => {
	it('the example of the form is sound and holds every key of a claim', () => {
		const example = formExampleOf()

		expect({
			faults: schemaFaultsOfAnswer(example),
			keys: Object.keys(example.claims?.[0] ?? {}).sort(),
		}).toEqual({ faults: [], keys: ['at', 'claim', 'line', 'note', 'result'] })
	})

	it.each<{ name: string; claim: Record<string, unknown>; faults: number }>([
		...['holds', 'differs', 'not-found', 'absent'].map((result) => ({
			name: `the result ${result}, named by the form -> taken by the schema`,
			claim: { ...claimOf(), result },
			faults: 0,
		})),
		{ name: 'a claim with no place -> taken', claim: claimOf(), faults: 0 },
		{
			name: 'a key the form does not name -> refused',
			claim: { ...claimOf(), by: 'x' },
			faults: 1,
		},
	])('$name', ({ claim, faults }) => {
		expect(schemaFaultsOfAnswer({ claims: [claim] })).toHaveLength(faults)
	})
})

type Folders = ReturnType<typeof judgedFoldersOf>
type PlaceCase = {
	name: string
	claim: (folders: Folders) => Claim
	refusedLooks?: number
	settled: string
}

/** A case of one claim given as a change to the sound one. */
function caseOf(params: {
	name: string
	change: Partial<Claim>
	settled: string
	refusedLooks?: number
}): PlaceCase {
	const { change, ...rest } = params
	return { ...rest, claim: () => claimOf(change) }
}

describe('settledClaimsOf: a claim whose place or line does not exist -> unproven', () => {
	it.each<PlaceCase>([
		caseOf({
			name: 'holds at a line of a file',
			change: { at: 'src/ended.ts:2' },
			settled: 'holds',
		}),
		caseOf({ name: 'holds at the last line', change: { at: 'src/ended.ts:3' }, settled: 'holds' }),
		caseOf({
			name: 'the last line of a file without a last newline',
			change: { at: 'src/open.ts:3' },
			settled: 'holds',
		}),
		caseOf({
			name: 'differs at a line of a file',
			change: { result: 'differs', at: 'src/open.ts:1' },
			settled: 'differs',
		}),
		...(['holds', 'differs'] as const).map((result) =>
			caseOf({
				name: `${result} at a range of lines of a file`,
				change: { result, at: 'src/ended.ts:1-3' },
				settled: result,
			}),
		),
		caseOf({ name: 'a range of one line', change: { at: 'src/open.ts:3-3' }, settled: 'holds' }),
		caseOf({ name: 'holds with no place', change: {}, settled: 'unproven' }),
		caseOf({ name: 'differs with no place', change: { result: 'differs' }, settled: 'unproven' }),
		...[
			['a missing file', 'src/none.ts:1'],
			['the line after the last newline', 'src/ended.ts:4'],
			['a line past the end', 'src/open.ts:4'],
			['line 0', 'src/ended.ts:0'],
			['a file with no line', 'src/ended.ts'],
			['a folder', 'src:1'],
			['a path that leaves by ..', '../elsewhere/secret.txt:1'],
			['a path that leaves by a link', 'link/secret.txt:1'],
			['a range that ends past the file', 'src/ended.ts:2-4'],
			['a range that runs backwards', 'src/ended.ts:3-1'],
			['a range from line 0', 'src/ended.ts:0-2'],
			['a range in a missing file', 'src/none.ts:1-2'],
			['a list of lines', 'src/ended.ts:1,3'],
			['a line that is no number', 'src/ended.ts:x'],
			['a range with no end', 'src/ended.ts:1-'],
		].map(([name, at]) => caseOf({ name, change: { at }, settled: 'unproven' })),
		{
			name: 'an absolute path outside',
			claim: ({ elsewhere }) => claimOf({ at: `${join(elsewhere, 'secret.txt')}:1` }),
			settled: 'unproven',
		},
		caseOf({
			name: 'differs at a missing file',
			change: { result: 'differs', at: 'src/none.ts:1' },
			settled: 'unproven',
		}),
		caseOf({
			name: 'the last line of the judged file',
			change: { line: 3, at: 'src/ended.ts:1' },
			settled: 'holds',
		}),
		caseOf({
			name: 'the line after the last newline of the judged file',
			change: { line: 4, at: 'src/ended.ts:1' },
			settled: 'unproven',
		}),
		caseOf({
			name: 'not-found on a line the judged file does not have',
			change: { line: 40, result: 'not-found' },
			settled: 'unproven',
		}),
		caseOf({
			name: 'absent on a line the judged file does not have',
			change: { line: 4, result: 'absent' },
			settled: 'unproven',
		}),
		caseOf({
			name: 'holds at line 1 of an empty file',
			change: { at: 'src/empty.ts:1' },
			settled: 'unproven',
		}),
		...(['not-found', 'absent'] as const).flatMap((result) => [
			caseOf({
				name: `${result} with a place stays`,
				change: { result, at: 'src/ended.ts:1' },
				settled: result,
			}),
			caseOf({
				name: `${result} with a place after a refused look`,
				change: { result, at: 'src/ended.ts:1' },
				refusedLooks: 1,
				settled: 'unproven',
			}),
		]),
		caseOf({ name: 'not-found stays', change: { result: 'not-found' }, settled: 'not-found' }),
		caseOf({ name: 'absent stays', change: { result: 'absent' }, settled: 'absent' }),
		caseOf({
			name: 'not-found after a refused look',
			change: { result: 'not-found' },
			refusedLooks: 1,
			settled: 'unproven',
		}),
		caseOf({
			name: 'absent after refused looks',
			change: { result: 'absent' },
			refusedLooks: 2,
			settled: 'unproven',
		}),
		caseOf({
			name: 'holds with its place after a refused look stays',
			change: { at: 'src/ended.ts:1' },
			refusedLooks: 1,
			settled: 'holds',
		}),
		caseOf({
			name: 'differs with its place after a refused look stays',
			change: { result: 'differs', at: 'src/ended.ts:1' },
			refusedLooks: 1,
			settled: 'differs',
		}),
		caseOf({
			name: 'holds with no place after a refused look is no better',
			change: {},
			refusedLooks: 1,
			settled: 'unproven',
		}),
	])('$name', ({ claim, refusedLooks, settled }) => {
		const folders = judgedFoldersOf()
		const given = claim(folders)

		expect(
			settledOfClaims({ claims: [given], repository: folders.repository, refusedLooks }),
		).toEqual([{ ...given, settled }])
	})

	it('the last line of a judged file without a last newline -> counted', () => {
		const { repository } = judgedFoldersOf()
		const claim = claimOf({ line: 3, at: 'src/ended.ts:1' })

		expect(settledOfClaims({ claims: [claim], repository, text: 'first\nsecond\nthird' })).toEqual([
			{ ...claim, settled: 'holds' },
		])
	})

	it('several claims -> each settled, in the order of the answer, its own words kept', () => {
		const { repository } = judgedFoldersOf()
		const claims = [
			claimOf({ line: 3, claim: 'third', at: 'src/ended.ts:1' }),
			claimOf({ line: 1, claim: 'first', result: 'differs', at: 'src/none.ts:1' }),
			claimOf({ line: 2, claim: 'second', result: 'absent', note: 'looked in src' }),
		]

		expect(settledOfClaims({ claims, repository })).toEqual([
			{ ...claims[0], settled: 'holds' },
			{ ...claims[1], settled: 'unproven' },
			{ ...claims[2], settled: 'absent' },
		])
	})
})
