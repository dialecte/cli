/** One config file read: entries and lines, the repos: entries, the file findings, CRLF like LF. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import {
	CONFIG_ALIAS_PROBLEM,
	CONFIG_COLLECTION_KEY_PROBLEM,
} from './read-config-file.constants.ts'
import { readConfigFile } from './read-config-file.ts'

import { describe, expect, it, onTestFinished, vi } from 'vitest'

import type { ConfigFileRead, ConfigFinding } from './config.types.ts'

const PERSONAL_TEXT = [
	'# personal settings',
	'schema: 1',
	'editor: zed  # inline comment',
	'load:',
	'  budget: 4',
	'',
	'repos:',
	'  github.com/example/repo:',
	'    editor: code',
	'    personProcesses: [zsh, node]',
	'',
].join('\n')

const PROJECT_TEXT = [
	'# project settings',
	'schema: 1',
	'baseBranch: main',
	'gate:',
	'  fast: [check]',
	'',
].join('\n')

/** Writes `text` to a file of a temporary folder. */
function writeText(text: string): string {
	const file = join(temporaryFolder('dialecte-config-file-'), 'file.yml')
	writeFileSync(file, text)
	return file
}

/** A read without its file path (two files of one text differ by it only). */
function withoutFile(read: ConfigFileRead): ConfigFileRead {
	return { ...read, file: '' }
}

/** A finding on `schema` or at `line`, its wording free. */
function finding(params: { file: string; line: number; key?: string }): ConfigFinding {
	return { ...params, problem: expect.stringMatching(/\S/) as unknown as string }
}

/** The personal read of `file`, or that it threw (a refused file must never throw). */
function readWithoutThrowing(file: string): { threw: boolean; read?: ConfigFileRead } {
	try {
		return { threw: false, read: readConfigFile({ file, layer: 'personal' }) }
	} catch {
		return { threw: true }
	}
}

describe('readConfigFile', () => {
	it('a personal file → entries and repos with their lines, comments ignored, schema not an entry', () => {
		const file = writeText(PERSONAL_TEXT)
		const layer = 'personal'

		expect(readConfigFile({ file, layer })).toEqual({
			missing: false,
			file,
			entries: [
				{ key: 'editor', value: 'zed', line: 3 },
				{ key: 'load', value: { budget: 4 }, line: 4 },
			],
			repos: [
				{
					repo: 'github.com/example/repo',
					line: 8,
					entries: [
						{ key: 'editor', value: 'code', line: 9 },
						{ key: 'personProcesses', value: ['zsh', 'node'], line: 10 },
					],
				},
			],
			findings: [],
		})
	})

	it('a project file → entries with their lines, no repos', () => {
		const file = writeText(PROJECT_TEXT)
		const layer = 'project'

		expect(readConfigFile({ file, layer })).toEqual({
			missing: false,
			file,
			entries: [
				{ key: 'baseBranch', value: 'main', line: 3 },
				{ key: 'gate', value: { fast: ['check'] }, line: 4 },
			],
			repos: [],
			findings: [],
		})
	})

	it.each([
		{ layer: 'personal', text: PERSONAL_TEXT },
		{ layer: 'project', text: PROJECT_TEXT },
	] as const)('the same $layer text with CRLF reads like the LF text', ({ layer, text }) => {
		const lf = writeText(text)
		const crlf = writeText(text.replaceAll('\n', '\r\n'))

		expect(withoutFile(readConfigFile({ file: crlf, layer }))).toEqual(
			withoutFile(readConfigFile({ file: lf, layer })),
		)
	})

	it('a missing file → missing', () => {
		const file = join(temporaryFolder('dialecte-config-file-'), 'absent.yml')

		expect(readConfigFile({ file, layer: 'personal' })).toEqual({ missing: true, file })
	})

	it('not YAML → one finding on the line of the error, no entry', () => {
		const file = writeText('schema: 1\neditor: zed\neditor: code\n')
		const layer = 'personal'

		expect(readConfigFile({ file, layer })).toEqual({
			missing: false,
			file,
			entries: [],
			repos: [],
			findings: [finding({ file, line: 3 })],
		})
	})

	it('a list at top level → a finding, no entry', () => {
		const file = writeText('- schema\n- editor\n')
		const layer = 'personal'

		expect(readConfigFile({ file, layer })).toEqual({
			missing: false,
			file,
			entries: [],
			repos: [],
			findings: [finding({ file, line: 1 })],
		})
	})

	it('schema: 2 → a finding naming schema on its line, entries still read', () => {
		const file = writeText('# c\nschema: 2\neditor: zed\n')
		const layer = 'personal'

		expect(readConfigFile({ file, layer })).toEqual({
			missing: false,
			file,
			entries: [{ key: 'editor', value: 'zed', line: 3 }],
			repos: [],
			findings: [finding({ file, line: 2, key: 'schema' })],
		})
	})

	it('schema: "1" (a text) → its kind named, so it is not mistaken for the number', () => {
		const file = writeText('schema: "1"\neditor: zed\n')
		const layer = 'personal'

		expect(readConfigFile({ file, layer })).toEqual({
			missing: false,
			file,
			entries: [{ key: 'editor', value: 'zed', line: 2 }],
			repos: [],
			findings: [
				{
					file,
					line: 1,
					key: 'schema',
					problem: 'schema holds a text, not the version this cli reads (1)',
				},
			],
		})
	})

	it('no schema → a finding naming schema (line 1), entries still read', () => {
		const file = writeText('editor: zed\n')
		const layer = 'personal'

		expect(readConfigFile({ file, layer })).toEqual({
			missing: false,
			file,
			entries: [{ key: 'editor', value: 'zed', line: 1 }],
			repos: [],
			findings: [finding({ file, line: 1, key: 'schema' })],
		})
	})

	it('a syntax error → one finding on the line of the error, no entry', () => {
		const file = writeText('schema: 1\neditor: zed\nload: {budget: 4\n')

		expect(readConfigFile({ file, layer: 'personal' })).toEqual({
			missing: false,
			file,
			entries: [],
			repos: [],
			findings: [finding({ file, line: 4 })],
		})
	})

	it('repos: in a project file → an ordinary entry, no repos', () => {
		const file = writeText('schema: 1\nrepos:\n  a: {}\n')

		expect(readConfigFile({ file, layer: 'project' })).toEqual({
			missing: false,
			file,
			entries: [{ key: 'repos', value: { a: {} }, line: 2 }],
			repos: [],
			findings: [],
		})
	})

	it('a path that is a folder → one finding at line 0, never a throw', () => {
		const file = join(temporaryFolder('dialecte-config-file-'), '.dialecterc')
		mkdirSync(file)

		expect(readConfigFile({ file, layer: 'project' })).toEqual({
			missing: false,
			file,
			entries: [],
			repos: [],
			findings: [finding({ file, line: 0 })],
		})
	})

	it.each([
		{
			name: 'an alias as a top-level value',
			text: 'schema: 1\nforbiddenWords: [*qzalias1]\n',
			secret: 'qzalias1',
			line: 2,
			problem: CONFIG_ALIAS_PROBLEM,
		},
		{
			name: 'an alias under repos:',
			text: 'schema: 1\nrepos:\n  qzrepo12: *qzalias1\n',
			secret: 'qzalias1',
			line: 3,
			problem: CONFIG_ALIAS_PROBLEM,
		},
		{
			name: 'a list as a key under a value',
			text: 'schema: 1\nload: {[qzkey1234]: 1}\n',
			secret: 'qzkey1234',
			line: 2,
			problem: CONFIG_COLLECTION_KEY_PROBLEM,
		},
		{
			name: 'a list as a top-level key',
			text: 'schema: 1\n? [qzkey1234]\n: 1\n',
			secret: 'qzkey1234',
			line: 2,
			problem: CONFIG_COLLECTION_KEY_PROBLEM,
		},
		{
			name: 'an unterminated quote',
			text: 'schema: 1\neditor: "qzquote12\n',
			secret: 'qzquote12',
			// the library puts the error at the end of the text, on the line after the quote (as `load: {budget: 4` is refused at its error's own line)
			line: 3,
			problem: expect.stringMatching(/^not valid YAML \([A-Z_]+\)$/) as unknown as string,
		},
	])('$name → one finding on its line, no entry, no file text, no warning', (row) => {
		const file = writeText(row.text)
		const warning = vi.spyOn(process, 'emitWarning').mockImplementation(() => undefined)
		onTestFinished(() => warning.mockRestore())

		const outcome = readWithoutThrowing(file)

		expect({
			threw: outcome.threw,
			findings: outcome.read?.missing === false ? outcome.read.findings : null,
			entries: outcome.read?.missing === false ? outcome.read.entries : null,
			repos: outcome.read?.missing === false ? outcome.read.repos : null,
			text: JSON.stringify(outcome.read ?? null).includes(row.secret),
			warned: warning.mock.calls.length,
		}).toEqual({
			threw: false,
			findings: [{ file, line: row.line, problem: row.problem }],
			entries: [],
			repos: [],
			text: false,
			warned: 0,
		})
	})

	it.each([
		{
			name: 'a text',
			text: 'schema: qzvalue12\neditor: zed\n',
			problem: 'schema holds a text, not the version this cli reads (1)',
		},
		{
			name: 'a list',
			text: 'schema: [qzvalue12]\neditor: zed\n',
			problem: 'schema holds a list, not the version this cli reads (1)',
		},
		{
			name: 'a binary tag (the base64 of qzvalue12)',
			text: 'schema: !!binary cXp2YWx1ZTEy\neditor: zed\n',
			problem: 'schema holds another kind of value, not the version this cli reads (1)',
		},
	])('schema holding $name → its kind named on its line, never its value', (row) => {
		const file = writeText(row.text)

		const read = readConfigFile({ file, layer: 'personal' })

		expect({
			findings: read.missing ? null : read.findings,
			text: JSON.stringify(read).includes('qzvalue12'),
		}).toEqual({
			findings: [{ file, line: 1, key: 'schema', problem: row.problem }],
			text: false,
		})
	})

	it('repos entries that are not mappings → each names its line and the kind it holds, never its repository', () => {
		const file = writeText('schema: 1\nrepos:\n  qzrepo123: 3\n  qzrepo456: [a]\n')

		const read = readConfigFile({ file, layer: 'personal' })

		expect({
			repos: read.missing ? null : read.repos,
			findings: read.missing ? null : read.findings,
			text: JSON.stringify(read).includes('qzrepo'),
		}).toEqual({
			repos: [],
			findings: [
				{
					file,
					line: 3,
					key: 'repos',
					problem: 'a repos entry holds a number, not a mapping of settings',
				},
				{
					file,
					line: 4,
					key: 'repos',
					problem: 'a repos entry holds a list, not a mapping of settings',
				},
			],
			text: false,
		})
	})
})
