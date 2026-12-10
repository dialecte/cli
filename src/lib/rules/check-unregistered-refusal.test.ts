import { findUnregisteredRefusals } from './check-unregistered-refusal.ts'

import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const FILE = 'src/commands/widget.ts'

function sourceOf(params: { text: string }): ts.SourceFile {
	return ts.createSourceFile(FILE, params.text, ts.ScriptTarget.Latest, true)
}

const REFUSAL_RETURN =
	"export function decide(): { refusal: string } { return { refusal: 'the id is negative here' } }\n"

type TestCase = {
	label: string
	file?: string
	text: string
	covered?: readonly string[]
}

describe('findUnregisteredRefusals: literals that are no sentence', () => {
	it.each<TestCase>([
		{
			label: 'a joiner template with a prefix call and a slot',
			text: "const line = `${verbPrefix('decide')}: ${refusal}`\n",
		},
		{ label: 'an indent template', text: 'const line = `  ${run}`\n' },
		{ label: 'an option name', text: "const option = '--run'\n" },
		{
			label: 'a git argument list',
			text: "const args = ['rev-parse', '--verify']\n",
		},
		{
			label: 'a path',
			text: "const path = 'src/lib/review-rounds/round-cap.ts'\n",
		},
		{ label: 'a separator', text: "const joined = parts.join(', ')\n" },
		{
			label: 'a sentence in a constants file of the list',
			file: 'src/commands/widget.constants.ts',
			text: REFUSAL_RETURN,
			covered: ['src/commands/widget.ts'],
		},
		{
			label: 'a sentence in a module the list does not hold',
			text: REFUSAL_RETURN,
			covered: ['src/commands/gadget.ts'],
		},
		{
			label: 'a sentence in a comment',
			text: '// the id is negative here\nexport const ID = 1\n',
		},
	])('$label → no finding', ({ file = FILE, text, covered = [FILE] }) => {
		expect(findUnregisteredRefusals({ file, sourceFile: sourceOf({ text }), covered })).toEqual([])
	})
})

describe('findUnregisteredRefusals: literals that are a sentence', () => {
	it.each<{ label: string; text: string; line: number }>([
		{
			label: 'a plain string at a refusal return',
			text: REFUSAL_RETURN,
			line: 1,
		},
		{
			label: 'a top-level declaration initializer',
			text: "export const ID = 1\nexport const REFUSAL = 'the id is negative here'\n",
			line: 2,
		},
		{
			label: 'a static piece of a template expression',
			text: 'export const line = `${id} is no file of the lot`\n',
			line: 1,
		},
		{
			label: 'a no-substitution template',
			text: 'export const REFUSAL = `the id is negative here`\n',
			line: 1,
		},
		{
			label: 'one punctuation mark between the words',
			text: "export const REFUSAL = 'deleted, base'\n",
			line: 1,
		},
	])('$label → one error on the literal', ({ text, line }) => {
		expect(
			findUnregisteredRefusals({ file: FILE, sourceFile: sourceOf({ text }), covered: [FILE] }).map(
				(finding) => ({ rule: finding.rule, severity: finding.severity, line: finding.line }),
			),
		).toEqual([{ rule: 'unregistered-refusal', severity: 'error', line }])
	})
})
