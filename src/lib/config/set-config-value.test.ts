/** The writer: edits one value of a config file keeping the rest byte for byte, creates a missing file with its header. */
import { chmodSync, lstatSync, readFileSync, readlinkSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { CONFIG_ALIAS_PROBLEM } from './read-config-file.constants.ts'
import { readConfigFile } from './read-config-file.ts'
import { setConfigValue } from './set-config-value.ts'

import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

import type { WritableConfigFile } from './config.types.ts'

const LOCAL_HEADER =
	'# Dialecte personal settings for this repository - never committed\nschema: 1\n'
const PERSONAL_HEADER = '# Dialecte personal settings - this machine, never committed\nschema: 1\n'

/** A folder holding `name` with `text` (no file when `text` is undefined); the path of the file. */
function fileOf(params: { name: string; text?: string }): string {
	const folder = temporaryFolder('dialecte-config-writer-')
	if (params.text !== undefined) writeFiles({ root: folder, files: { [params.name]: params.text } })
	return join(folder, params.name)
}

/** The text of a file. */
function textOf(file: string): string {
	return readFileSync(file, 'utf8')
}

/** The value of a top-level key as the file reads back (undefined when the file or the key is missing). */
function entryValueOf(params: { file: string; key: string }): unknown {
	const read = readConfigFile({ file: params.file, layer: 'local' })
	return read.missing ? undefined : read.entries.find((entry) => entry.key === params.key)?.value
}

describe('setConfigValue, exact bytes', { timeout: STORE_CASE_TIMEOUT }, () => {
	const CASES: {
		name: string
		layer: WritableConfigFile
		fileName: string
		before?: string
		path: string
		value: unknown
		after: string
	}[] = [
		{
			name: 'a missing local file → header, schema, the value',
			layer: 'local',
			fileName: '.dialecterc.local',
			path: 'baseBranch',
			value: 'develop',
			after: `${LOCAL_HEADER}baseBranch: develop\n`,
		},
		{
			name: 'a missing personal file → its own header and a nested value',
			layer: 'personal',
			fileName: 'dialecte/config.yml',
			path: 'load.budget',
			value: 10,
			after: `${PERSONAL_HEADER}load:\n  budget: 10\n`,
		},
		{
			name: 'a changed scalar keeps the comments around it and the blank lines',
			layer: 'local',
			fileName: '.dialecterc.local',
			before: '# top comment\nschema: 1\n\n# the branch\nbaseBranch: main # trailing\n\n# end\n',
			path: 'baseBranch',
			value: 'develop',
			after: '# top comment\nschema: 1\n\n# the branch\nbaseBranch: develop # trailing\n\n# end\n',
		},
		{
			name: 'a new nested key is added at the end, the rest untouched',
			layer: 'local',
			fileName: '.dialecterc.local',
			before: '# c\nschema: 1\nbaseBranch: main\n',
			path: 'tdd.runner',
			value: 'vitest',
			after: '# c\nschema: 1\nbaseBranch: main\ntdd:\n  runner: vitest\n',
		},
		{
			name: 'a CRLF file keeps its line endings, every untouched line identical (D23)',
			layer: 'local',
			fileName: '.dialecterc.local',
			before: '# c\r\nschema: 1\r\n\r\nbaseBranch: main # b\r\ngate:\r\n  fast: [check]\r\n',
			path: 'baseBranch',
			value: 'develop',
			after: '# c\r\nschema: 1\r\n\r\nbaseBranch: develop # b\r\ngate:\r\n  fast: [check]\r\n',
		},
		{
			name: 'a new key in a CRLF file is added with CRLF too (D23)',
			layer: 'local',
			fileName: '.dialecterc.local',
			before: 'schema: 1\r\nbaseBranch: main\r\n',
			path: 'tdd.runner',
			value: 'vitest',
			after: 'schema: 1\r\nbaseBranch: main\r\ntdd:\r\n  runner: vitest\r\n',
		},
		{
			name: 'a 4-space file: gate.fast replaced, its sibling kept, written with its own indent',
			layer: 'local',
			fileName: '.dialecterc.local',
			before: 'schema: 1\ngate:\n    fast: [a]\n    full: [b]\n',
			path: 'gate.fast',
			value: ['c'],
			after: 'schema: 1\ngate:\n    fast: [c]\n    full: [b]\n',
		},
		{
			name: 'a 4-space file: a new nested key joins its parent with 4 spaces',
			layer: 'local',
			fileName: '.dialecterc.local',
			before: 'schema: 1\ngate:\n    fast: [a]\n',
			path: 'gate.full',
			value: ['b'],
			after: 'schema: 1\ngate:\n    fast: [a]\n    full: [b]\n',
		},
		{
			name: 'block-scalar content never sets the indent: 2-space file, the note block kept byte for byte',
			layer: 'local',
			fileName: '.dialecterc.local',
			before: 'schema: 1\nnote: |\n    see: x\ngate:\n  fast: [a]\n',
			path: 'gate.full',
			value: ['b'],
			after: 'schema: 1\nnote: |\n    see: x\ngate:\n  fast: [a]\n  full: [b]\n',
		},
	]

	it.each(CASES)('$name', ({ layer, fileName, before, path, value, after }) => {
		const file = fileOf({ name: fileName, text: before })

		expect(setConfigValue({ file, layer, path, value })).toEqual({ written: true })
		expect(textOf(file)).toEqual(after)
	})
})

describe('setConfigValue, a splice that cannot hold', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('mixed indents (gate at 2, a sibling map at 4) → the written text parses and reads back as the edited document', () => {
		const file = fileOf({
			name: '.dialecterc',
			text: 'schema: 1\ngate:\n  fast: [a]\ntdd:\n    runner: vitest\n',
		})

		expect(setConfigValue({ file, layer: 'local', path: 'tdd.extra', value: ['p'] })).toEqual({
			written: true,
		})

		expect(parse(textOf(file))).toEqual({
			schema: 1,
			gate: { fast: ['a'] },
			tdd: { runner: 'vitest', extra: ['p'] },
		})
	})
})

describe('setConfigValue, a list value', { timeout: STORE_CASE_TIMEOUT }, () => {
	const BEFORE = [
		'# Dialecte project settings - shared, committed',
		'',
		'tdd: { runner: vitest }',
		'schema: 1',
		'# the base',
		'baseBranch: main',
		'',
		'gate:',
		'  # the fast steps',
		'  fast: [check, test]',
		'  full: [check, build] # the full ones',
		'',
		'# the end',
		'',
	]

	it('replaces gate.fast: the lines before and after are identical, the value reads back', () => {
		const file = fileOf({ name: '.dialecterc', text: BEFORE.join('\n') })
		expect(setConfigValue({ file, layer: 'local', path: 'gate.fast', value: ['check'] })).toEqual({
			written: true,
		})
		const lines = textOf(file).split('\n')
		const fastLine = lines.findIndex((line) => line.startsWith('  fast:'))
		const fullLine = lines.findIndex((line) => line.startsWith('  full:'))

		expect({
			head: lines.slice(0, fastLine),
			tail: lines.slice(fullLine),
			between: entryValueOf({ file, key: 'gate' }),
		}).toEqual({
			head: BEFORE.slice(0, 9),
			tail: BEFORE.slice(10),
			between: { fast: ['check'], full: ['check', 'build'] },
		})
	})

	it('a new file holding a list reads back as that list', () => {
		const file = fileOf({ name: 'dialecte/config.yml' })
		expect(
			setConfigValue({ file, layer: 'personal', path: 'personProcesses', value: ['zsh', 'node'] }),
		).toEqual({ written: true })

		expect({
			read: readConfigFile({ file, layer: 'personal' }),
		}).toEqual({
			read: {
				missing: false,
				file,
				entries: [{ key: 'personProcesses', value: ['zsh', 'node'], line: 3 }],
				repos: [],
				findings: [],
			},
		})
	})
})

describe('setConfigValue, the file it writes', { timeout: STORE_CASE_TIMEOUT }, () => {
	const MODE_MASK = 0o777

	it.skipIf(process.platform === 'win32')('an existing file of mode 0o640 stays 0o640', () => {
		const file = fileOf({ name: '.dialecterc.local', text: 'schema: 1\n' })
		chmodSync(file, 0o640)

		setConfigValue({ file, layer: 'local', path: 'editor', value: 'zed' })

		expect(lstatSync(file).mode & MODE_MASK).toEqual(0o640)
	})

	it.skipIf(process.platform === 'win32')('a new file is created with mode 0o600', () => {
		const file = fileOf({ name: '.dialecterc.local' })

		setConfigValue({ file, layer: 'local', path: 'editor', value: 'zed' })

		expect(lstatSync(file).mode & MODE_MASK).toEqual(0o600)
	})

	it.skipIf(process.platform === 'win32')(
		'a config.yml that is a link to a file → the link is kept, its target is written',
		() => {
			const target = fileOf({ name: 'dotfiles/config.yml', text: 'schema: 1\neditor: code\n' })
			const link = join(temporaryFolder('dialecte-config-link-'), 'config.yml')
			symlinkSync(target, link)

			setConfigValue({ file: link, layer: 'personal', path: 'editor', value: 'zed' })

			expect({
				isLink: lstatSync(link).isSymbolicLink(),
				target: textOf(target),
			}).toEqual({ isLink: true, target: 'schema: 1\neditor: zed\n' })
		},
	)
})

/** What the writer answered on `file`, or the name of what it threw (a refused file must never throw). */
function answerOf(params: { file: string; layer: WritableConfigFile }): unknown {
	try {
		return setConfigValue({ ...params, path: 'editor', value: 'zed' })
	} catch (error) {
		return { thrown: error instanceof Error ? error.name : String(error) }
	}
}

/** Where a symbolic link points, or null when `link` is not one any more. */
function linkTargetOf(link: string): string | null {
	try {
		return readlinkSync(link)
	} catch {
		return null
	}
}

describe('setConfigValue, a file it cannot read safely', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each([
		{
			name: 'a schema that is not 1',
			text: 'schema: 2\neditor: code\n',
			line: 1,
			problem: 'schema holds a number, not the version this cli reads (1)',
		},
		{
			name: 'an alias',
			text: 'schema: 1\neditor: *qzalias1\n',
			line: 2,
			problem: CONFIG_ALIAS_PROBLEM,
		},
	])('$name → refused on its line, the bytes unchanged', (row) => {
		const file = fileOf({ name: 'dialecte/config.yml', text: row.text })

		const outcome = answerOf({ file, layer: 'personal' })

		expect({ outcome, text: textOf(file) }).toEqual({
			outcome: { refused: expect.objectContaining({ file, line: row.line, problem: row.problem }) },
			text: row.text,
		})
	})

	it.skipIf(process.platform === 'win32')(
		'a config.yml that is a link to nothing → refused, the link kept and nothing created',
		() => {
			const missing = join(temporaryFolder('dialecte-config-target-'), 'config.yml')
			const link = join(temporaryFolder('dialecte-config-link-'), 'config.yml')
			symlinkSync(missing, link)

			const outcome = answerOf({ file: link, layer: 'personal' })

			expect({
				outcome,
				isLink: lstatSync(link).isSymbolicLink(),
				pointsTo: linkTargetOf(link),
				created: readConfigFile({ file: missing, layer: 'personal' }).missing === false,
			}).toEqual({
				outcome: {
					refused: expect.objectContaining({
						file: link,
						line: 0,
						problem: expect.stringContaining('symbolic link to nothing') as unknown as string,
					}),
				},
				isLink: true,
				pointsTo: missing,
				created: false,
			})
		},
	)

	it.skipIf(process.platform === 'win32')(
		'a .dialecterc.local that is a link to a file of schema 1 → refused as a link, the link and the target bytes unchanged',
		() => {
			const targetText = 'schema: 1\neditor: code\n'
			const target = fileOf({ name: 'decoy/config.yml', text: targetText })
			const link = join(temporaryFolder('dialecte-config-link-'), '.dialecterc.local')
			symlinkSync(target, link)

			const outcome = answerOf({ file: link, layer: 'local' })

			expect({
				outcome,
				pointsTo: linkTargetOf(link),
				target: textOf(target),
			}).toEqual({
				outcome: {
					refused: {
						file: link,
						line: 0,
						problem: expect.stringContaining('is a symbolic link, so nothing') as unknown as string,
					},
				},
				pointsTo: target,
				target: targetText,
			})
		},
	)
})

describe(
	'setConfigValue, a file holding only a finding of one key',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each([
			{ name: 'repos that is not a mapping', text: 'schema: 1\nrepos: 3\n' },
			{
				name: 'a repos entry that is not a mapping',
				text: 'schema: 1\nrepos:\n  github.com/example/repo: 3\n',
			},
		])(
			'corpora written into a config.yml with $name → written, the finding left as it is',
			(row) => {
				const file = fileOf({ name: 'dialecte/config.yml', text: row.text })

				const outcome = setConfigValue({
					file,
					layer: 'personal',
					path: 'corpora.licensed-a',
					value: { xsd: '/somewhere/Licensed.xsd' },
				})

				expect({ outcome, text: textOf(file) }).toEqual({
					outcome: { written: true },
					text: `${row.text}corpora:\n  licensed-a:\n    xsd: /somewhere/Licensed.xsd\n`,
				})
			},
		)
	},
)
