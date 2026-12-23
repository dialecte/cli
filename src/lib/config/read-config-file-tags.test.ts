/** A tagged value is refused on its line, never read or printed; an anchor, a merge key, a BOM stay as today. */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { HOST_PLATFORM } from '../../../test/config-workspace.constants.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { outputOf } from '../../commands/__tests__/config-call.ts'
import { createSettingsWorkspace } from './__tests__/settings-workspace.ts'
import {
	TAG_REFUSAL_TEXT,
	TAGGED_BINARY_TEXT,
	TAGGED_BINARY_WORD,
} from './read-config-file-tags.constants.ts'
import { readConfigFile } from './read-config-file.ts'
import { resolveConfig } from './resolve-config.ts'

import { describe, expect, it } from 'vitest'

/** Writes `text` to a file of a temporary folder. */
function writeText(text: string): string {
	const file = join(temporaryFolder('dialecte-config-tags-'), 'file.yml')
	writeFileSync(file, text)
	return file
}

describe('readConfigFile, a tagged value', () => {
	it.each([
		{
			name: 'an unknown tag',
			text: 'schema: 1\neditor: !qz qzvalue12\n',
			line: 2,
			secret: 'qzvalue12',
		},
		{ name: 'a !!set', text: 'schema: 1\nload: !!set {qzvalue12}\n', line: 2, secret: 'qzvalue12' },
		{
			name: 'a !!timestamp',
			text: 'schema: 1\neditor: !!timestamp 2001-12-14\n',
			line: 2,
			secret: '2001-12-14',
		},
		{
			name: 'a tagged schema',
			text: `schema: !!binary ${TAGGED_BINARY_TEXT}\neditor: zed\n`,
			line: 1,
			secret: TAGGED_BINARY_WORD,
		},
	])('$name → the tag refusal on its line, no entry, no text of the file', (row) => {
		const file = writeText(row.text)

		const read = readConfigFile({ file, layer: 'personal' })

		expect({
			findings: read.missing ? null : read.findings,
			entries: read.missing ? null : read.entries,
			text: JSON.stringify(read).includes(row.secret),
		}).toEqual({
			findings: [{ file, line: row.line, problem: TAG_REFUSAL_TEXT }],
			entries: [],
			text: false,
		})
	})

	it.each([
		{ name: 'an unknown tag', text: 'schema: 1\neditor: !qz x\n', line: 2 },
		{ name: 'a !!set', text: 'schema: 1\nload: !!set {budget}\n', line: 2 },
		{ name: 'a !!timestamp', text: 'schema: 1\neditor: !!timestamp 2001-12-14\n', line: 2 },
		{
			name: 'a tagged schema',
			text: `schema: !!binary ${TAGGED_BINARY_TEXT}\neditor: zed\n`,
			line: 1,
		},
	])('resolveConfig over $name → the tag refusal, no throw, no warning, no write', async (row) => {
		const workspace = createSettingsWorkspace({ personal: row.text })

		const captured = await outputOf(() =>
			resolveConfig({
				root: workspace.root,
				environment: workspace.environment,
				platform: HOST_PLATFORM,
				home: workspace.home,
			}),
		)

		expect({
			refusals: 'result' in captured.outcome ? captured.outcome.result.refusals : null,
			values: 'result' in captured.outcome ? captured.outcome.result.values : null,
			warnings: captured.warnings,
			stderr: captured.stderr,
		}).toEqual({
			refusals: [{ file: workspace.personalFile, line: row.line, problem: TAG_REFUSAL_TEXT }],
			values: [],
			warnings: [],
			stderr: [],
		})
	})
})

describe('readConfigFile, read as today', () => {
	it.each([
		{
			name: 'an anchor without an alias',
			text: 'schema: 1\neditor: &qzanchor zed\n',
			entries: [{ key: 'editor', value: 'zed', line: 2 }],
		},
		{
			name: 'a top-level merge key (a plain key)',
			text: 'schema: 1\n<<: {budget: 1}\n',
			entries: [{ key: '<<', value: { budget: 1 }, line: 2 }],
		},
		{
			name: 'a byte order mark',
			text: '\uFEFFschema: 1\neditor: zed\n',
			entries: [{ key: 'editor', value: 'zed', line: 2 }],
		},
	])('$name → its entries, no finding', (row) => {
		const file = writeText(row.text)

		const read = readConfigFile({ file, layer: 'personal' })

		expect({
			findings: read.missing ? null : read.findings,
			entries: read.missing ? null : read.entries,
		}).toEqual({ findings: [], entries: row.entries })
	})

	it('a second document → refused by its code MULTIPLE_DOCS, no entry', () => {
		const file = writeText('schema: 1\neditor: zed\n---\neditor: code\n')

		const read = readConfigFile({ file, layer: 'personal' })

		expect({
			problems: read.missing ? null : read.findings.map((finding) => finding.problem),
			entries: read.missing ? null : read.entries,
		}).toEqual({ problems: ['not valid YAML (MULTIPLE_DOCS)'], entries: [] })
	})
})

describe('readConfigFile, a YAML warning', () => {
	it('a directive the parser warns of → refused file-level by the warning code, on its line, no entry', () => {
		const file = writeText('%FOO bar\n---\nschema: 1\neditor: x\n')

		const read = readConfigFile({ file, layer: 'personal' })

		expect({
			findings: read.missing ? null : read.findings,
			entries: read.missing ? null : read.entries,
		}).toEqual({
			findings: [{ file, line: 1, problem: 'not valid YAML (BAD_DIRECTIVE)' }],
			entries: [],
		})
	})
})
