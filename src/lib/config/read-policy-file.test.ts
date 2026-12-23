/** The policy file reader: strict JSON, `schema: 1`, `settings` and `bounds` with their lines, a digest of the body. */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { readPolicyFile } from './read-policy-file.ts'

import { describe, expect, it } from 'vitest'

/** A policy file holding `text`: its path. */
function fileOf(text: string): string {
	const file = join(temporaryFolder('dialecte-policy-'), 'dialecte-policy.json')
	writeFileSync(file, text)
	return file
}

const BODY = `{
  "schema": 1,
  "settings": {
    "hotFileOwners": { "a/**": { "owner": "x" } }
  },
  "bounds": {
    "load.budget": { "max": 4 }
  }
}
`
const RESPACED =
	'{"settings":{"hotFileOwners":{"a/**":{"owner":"x"}}},"bounds":{"load.budget":{"max":4}},"schema":1}'

describe('readPolicyFile', () => {
	it('no file → missing', () => {
		const file = join(temporaryFolder('dialecte-policy-'), 'dialecte-policy.json')

		expect(readPolicyFile({ file })).toEqual({ missing: true, file })
	})

	it('a valid file → its settings and bounds with their lines, no finding, a sha256 digest', () => {
		const file = fileOf(BODY)

		expect(readPolicyFile({ file })).toEqual({
			missing: false,
			file,
			digest: expect.stringMatching(/^[0-9a-f]{64}$/),
			settings: [{ key: 'hotFileOwners', value: { 'a/**': { owner: 'x' } }, line: 4 }],
			bounds: [{ path: 'load.budget', bound: { max: 4 }, line: 7 }],
			findings: [],
		})
	})

	it('the digest ignores spacing and key order', () => {
		const spaced = fileOf(BODY)
		const respaced = fileOf(RESPACED)

		expect(readPolicyFile({ file: respaced })).toMatchObject({
			digest: (readPolicyFile({ file: spaced }) as { digest: string }).digest,
		})
	})

	it('the digest follows a changed value', () => {
		const original = fileOf(BODY)
		const changed = fileOf(BODY.replace('"max": 4', '"max": 5'))

		expect(readPolicyFile({ file: changed })).not.toMatchObject({
			digest: (readPolicyFile({ file: original }) as { digest: string }).digest,
		})
	})

	it.each([
		{
			name: 'a comment',
			text: '{\n  "schema": 1, // note\n  "settings": {}\n}\n',
			line: 2,
			reason: 'InvalidCommentToken',
		},
		{
			name: 'a trailing comma',
			text: '{\n  "schema": 1,\n  "settings": {},\n}\n',
			line: 3,
			reason: 'PropertyNameExpected',
		},
		{ name: 'YAML text', text: 'schema: 1\nsettings: {}\n', line: 1, reason: 'InvalidSymbol' },
	])('$name → a file-level finding on its line', ({ text, line, reason }) => {
		const file = fileOf(text)

		expect(readPolicyFile({ file })).toEqual({
			missing: false,
			file,
			settings: [],
			bounds: [],
			findings: [{ file, line, problem: `the policy file must be strict JSON: ${reason}` }],
		})
	})

	it.each([
		{ name: 'a comment', text: '{\n  "schema": 1, // note\n  "settings": {}\n}\n' },
		{ name: 'a trailing comma', text: '{\n  "schema": 1,\n  "settings": {},\n}\n' },
		{ name: 'YAML text', text: 'schema: 1\n' },
		{ name: 'schema missing', text: '{ "settings": {} }\n' },
		{ name: 'schema 2', text: '{\n  "schema": 2\n}\n' },
	])('$name → no digest', ({ text }) => {
		expect(readPolicyFile({ file: fileOf(text) })).not.toHaveProperty('digest')
	})

	it('schema missing → refused, naming schema', () => {
		const file = fileOf('{ "settings": {} }\n')

		expect(readPolicyFile({ file })).toEqual({
			missing: false,
			file,
			settings: [],
			bounds: [],
			findings: [
				{ file, line: 1, key: 'schema', problem: 'schema is missing: write "schema": 1 first' },
			],
		})
	})

	it('schema 2 → refused with the cli-upgrade wording', () => {
		expect(readPolicyFile({ file: fileOf('{\n  "schema": 2\n}\n') })).toMatchObject({
			findings: [
				{
					line: 2,
					key: 'schema',
					problem: 'schema 2 is not the version this cli reads (1): upgrade the cli',
				},
			],
		})
	})

	it('a top-level member other than schema, settings, bounds → a finding on its line', () => {
		const file = fileOf('{\n  "schema": 1,\n  "owners": {}\n}\n')

		expect(readPolicyFile({ file })).toEqual({
			missing: false,
			file,
			settings: [],
			bounds: [],
			findings: [
				{
					file,
					line: 3,
					key: 'owners',
					problem: "'owners' is not a member of the policy file (schema, settings, bounds)",
				},
			],
		})
	})

	it('a settings key written twice → one finding on the repeated key, no digest', () => {
		const file = fileOf(`{
  "schema": 1,
  "settings": {
    "hotFileOwners": { "a/**": { "owner": "x" } },
    "hotFileOwners": { "b/**": { "owner": "y" } }
  }
}
`)

		expect(readPolicyFile({ file })).toEqual({
			missing: false,
			file,
			settings: [
				{ key: 'hotFileOwners', value: { 'a/**': { owner: 'x' } }, line: 4 },
				{ key: 'hotFileOwners', value: { 'b/**': { owner: 'y' } }, line: 5 },
			],
			bounds: [],
			findings: [
				{
					file,
					line: 5,
					key: 'hotFileOwners',
					problem: "'hotFileOwners' is written more than once in one object: write it once",
				},
			],
		})
	})

	it('a top-level member written twice → one finding on the repeated member, no digest', () => {
		const file = fileOf('{\n  "schema": 1,\n  "schema": 1\n}\n')

		expect(readPolicyFile({ file })).toMatchObject({
			missing: false,
			findings: [
				{
					file,
					line: 3,
					key: 'schema',
					problem: "'schema' is written more than once in one object: write it once",
				},
			],
		})
		expect(readPolicyFile({ file })).not.toHaveProperty('digest')
	})

	it.each([
		{
			name: 'a bound written twice',
			text: '{\n  "schema": 1,\n  "bounds": {\n    "load.budget": {\n      "max": 4,\n      "max": 9\n    }\n  }\n}\n',
			repeats: [{ line: 6, key: 'max' }],
		},
		{
			name: 'an object inside an array in a setting',
			text: '{\n  "schema": 1,\n  "settings": {\n    "hotFileOwners": [\n      { "owner": "x",\n        "owner": "y" }\n    ]\n  }\n}\n',
			repeats: [{ line: 6, key: 'owner' }],
		},
		{
			name: 'a key written three times',
			text: '{\n  "schema": 1,\n  "settings": {\n    "gate": 1,\n    "gate": 2,\n    "gate": 3\n  }\n}\n',
			repeats: [
				{ line: 5, key: 'gate' },
				{ line: 6, key: 'gate' },
			],
		},
	])('$name → one finding per repeated key on its line, no digest', ({ text, repeats }) => {
		const file = fileOf(text)

		const read = readPolicyFile({ file })

		expect(read).toMatchObject({
			missing: false,
			findings: repeats.map(({ line, key }) => ({
				file,
				line,
				key,
				problem: `'${key}' is written more than once in one object: write it once`,
			})),
		})
		expect(read).not.toHaveProperty('digest')
	})

	it('a truncated file → the strict-JSON refusal holds no text of the file', () => {
		const file = fileOf('{"a": "qzvalueword"')

		const read = readPolicyFile({ file })

		expect({
			refused: read.missing ? null : read.findings.length > 0,
			text: JSON.stringify(read).includes('qzvalueword'),
		}).toEqual({ refused: true, text: false })
	})
})
