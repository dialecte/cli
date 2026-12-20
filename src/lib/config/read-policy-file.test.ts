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
		{ name: 'a comment', text: '{\n  "schema": 1, // note\n  "settings": {}\n}\n', line: 2 },
		{ name: 'a trailing comma', text: '{\n  "schema": 1,\n  "settings": {},\n}\n', line: 3 },
		{ name: 'YAML text', text: 'schema: 1\nsettings: {}\n', line: 1 },
	])('$name → a file-level finding on its line', ({ text, line }) => {
		expect(readPolicyFile({ file: fileOf(text) })).toMatchObject({
			missing: false,
			findings: [{ line }],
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
		expect(readPolicyFile({ file: fileOf('{ "settings": {} }\n') })).toMatchObject({
			findings: [{ line: 1, key: 'schema', problem: expect.stringMatching(/schema/) }],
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
		expect(
			readPolicyFile({ file: fileOf('{\n  "schema": 1,\n  "owners": {}\n}\n') }),
		).toMatchObject({
			findings: [{ line: 3, key: 'owners', problem: expect.stringMatching(/owners/) }],
		})
	})
})
