/** The personal half of the settings pin stays on the machine; the whole wording of `lot settings` lines. HOME, XDG_CONFIG_HOME and git's config are a case's own. */
import { mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

import { LOT_NAME, LOT_SUMMARY } from '../../test/lot-describe.constants.ts'
import { changeRequestLot } from '../../test/lot-describe.ts'
import {
	budget,
	machineLot,
	pinnedLot,
	pinOf,
	record,
	recordedAt,
	recordFiles,
	textsOf,
	writeText,
} from '../../test/lot-station-settings.ts'
import { station } from '../../test/lot-station-workspace.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { PERSONAL_RECORDS_FOLDER } from '../lib/settings-pin/settings-pin.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const SOURCE_ROOT = join(import.meta.dirname, '..')

/** The files below `root`, as paths relative to it, those under a folder of `skipped` left out. */
function filesOf(params: { root: string; skipped?: string[] }): string[] {
	const { root, skipped = [] } = params
	return readdirSync(root, { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile())
		.map((entry) => relative(root, join(entry.parentPath, entry.name)))
		.filter((file) => !file.split(sep).some((segment) => skipped.includes(segment)))
}

/** The files below `root` that hold one of `words`. */
function holding(params: { root: string; words: string[]; skipped?: string[] }): string[] {
	return filesOf(params).filter(function holdsOne(file) {
		const text = readFileSync(join(params.root, file), 'utf8')
		return params.words.some((word) => text.includes(word))
	})
}

/** A lot pinned, started under a changed personal value, then re-pinned: two personal hashes, each recorded. */
function recordedLot() {
	const machine = pinnedLot()
	const { lot } = machine
	const first = pinOf(lot).personal.personal
	budget(5)(machine)
	const second = pinOf(lot).personal.personal
	station(lot, ['start', 'implement'])
	return { machine, hashes: [first, second] }
}

describe('the personal half', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('the personal hash of a pinned lot -> in no file of the git common folder, the worktree or an export, nor in any command output', () => {
		const { machine, hashes } = recordedLot()
		const { lot } = machine
		const exported = temporaryFolder('dialecte-export-')

		const outputs = [
			['settings', lot.name],
			['settings', lot.name, '--json'],
			['settings', lot.name, '--repin', '--by', 'person-a', '--reason', 'a new bound'],
			['prime', lot.name],
			['prime', lot.name, '--json'],
			['status', lot.name],
			['status', lot.name, '--json'],
			['report', lot.name],
			['report', lot.name, '--json'],
			['export', lot.name, exported],
		].map((argv) => runLot({ cwd: lot.cwd, argv, now: new Date(recordedAt()) }))

		// `lot describe` renders only a lot whose worktree is committed: one of its own, pinned under the same settings
		const committed = changeRequestLot()
		record({ lot: { ...committed, name: LOT_NAME }, entry: { op: 'pin' } })
		const cwd = committed.workspace.repository
		const described = runLot({ cwd, argv: ['describe', LOT_NAME, '--print'] })

		// the lot folders, the cards log and the registries live in the git common folder
		const common = join(lot.workspace.repository, '.git')
		const skipped = [PERSONAL_RECORDS_FOLDER, 'objects']
		expect({
			answered: outputs.map((result) => result.exitCode),
			described: [described.exitCode, described.output.includes(LOT_SUMMARY)],
			printed: [...outputs, described].filter((result) =>
				hashes.some((hash) => result.output.includes(hash)),
			),
			stored: holding({ root: common, words: hashes, skipped }),
			worktree: holding({ root: lot.worktree, words: hashes }),
			exported: holding({ root: exported, words: hashes }),
			copied: filesOf({ root: exported }).some((file) => file.endsWith('settings.jsonl')),
			// the search finds the hashes where they do belong
			personal: holding({ root: join(common, PERSONAL_RECORDS_FOLDER), words: hashes }),
		}).toStrictEqual({
			answered: outputs.map(() => 0),
			described: [0, true],
			printed: [],
			stored: [],
			worktree: [],
			exported: [],
			copied: true,
			personal: [`${lot.name}.jsonl`],
		})
	})

	it('`lot settings` reads the personal records and their folder stays named in one source file', () => {
		const { machine } = recordedLot()
		const { lot } = machine
		writeText({ file: machine.configFile, text: 'schema: 1\n' })

		const result = runLot({ cwd: lot.cwd, argv: ['settings', lot.name, '--json'] })

		const sources = filesOf({ root: SOURCE_ROOT }).filter(
			(file) => file.endsWith('.ts') && !file.endsWith('.test.ts'),
		)
		const named = sources.filter((file) =>
			readFileSync(join(SOURCE_ROOT, file), 'utf8').includes(PERSONAL_RECORDS_FOLDER),
		)
		expect([result.exitCode, named]).toStrictEqual([
			0,
			[join('lib', 'settings-pin', 'settings-pin.constants.ts')],
		])
	})
})

type Machine = ReturnType<typeof machineLot>

const USAGE =
	'lot settings: expected <id> [--json], or <id> --repin --by <who> --reason <text>, each of one line'
const REPIN_WORDS = ['--repin', '--by', 'person-a', '--reason', 'a new bound']

const REFUSED_REPINS: {
	name: string
	line: string
	machine?: () => Machine
	arrange?: (machine: Machine) => void
}[] = [
	{
		name: 'a re-pin of a simulated lot',
		line: 'lot settings: {lot} is simulated: it has no pin: nothing written',
		machine: () => machineLot({ simulated: true }),
	},
	{
		name: 'a re-pin without the worktree',
		line: 'lot settings: {lot} has no worktree to read its settings from: nothing written',
		arrange: ({ lot }) => rmSync(lot.worktree, { recursive: true }),
	},
	{
		name: 'a re-pin with a settings file that does not read',
		line: 'lot settings: the settings are refused, nothing written: {worktree}/dialecte.json cannot be read: EISDIR',
		arrange: ({ lot }) => mkdirSync(join(lot.worktree, 'dialecte.json')),
	},
]

describe('`lot settings`: its lines', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it.each(REFUSED_REPINS)(
		'$name -> its whole line, both record files as they were',
		({ machine, arrange, line }) => {
			const made = machine?.() ?? pinnedLot()
			const { lot } = made
			arrange?.(made)
			const before = textsOf(lot)

			const result = runLot({ cwd: lot.cwd, argv: ['settings', lot.name, ...REPIN_WORDS] })

			const expected = line.replace('{lot}', lot.name).replace('{worktree}', lot.worktree)
			const seen = [result.exitCode, result.output, textsOf(lot)]
			expect(seen).toStrictEqual([2, expected, before])
		},
	)

	it('a read of a record file that does not read -> exit 2 and its whole line', () => {
		const { lot } = pinnedLot()
		const file = recordFiles(lot).repository
		rmSync(file)
		mkdirSync(file)

		const result = runLot({ cwd: lot.cwd, argv: ['settings', lot.name] })

		expect([result.exitCode, result.output]).toStrictEqual([
			2,
			`lot settings: ${file} cannot be read: EISDIR`,
		])
	})

	it('a read of a record file that does not read, with --json -> the line as the error', () => {
		const { lot } = machineLot()
		const file = recordFiles(lot).repository
		mkdirSync(file)

		const result = runLot({ cwd: lot.cwd, argv: ['settings', lot.name, '--json'] })

		const error = `lot settings: ${file} cannot be read: EISDIR`
		expect([result.exitCode, JSON.parse(result.output)]).toStrictEqual([
			2,
			{ schema: 1, error, next: null },
		])
	})

	it('no <id>, with --json -> the usage line as the error', () => {
		const { lot } = machineLot()

		const result = runLot({ cwd: lot.cwd, argv: ['settings', '--json'] })

		expect([result.exitCode, JSON.parse(result.output)]).toStrictEqual([
			2,
			{ schema: 1, error: USAGE, usage: expect.any(String), next: null },
		])
	})

	it('a lot pinned without a policy file -> policy=none', () => {
		const { lot } = machineLot()
		record({ lot, entry: { op: 'pin' } })
		const { code, profiles } = pinOf(lot).repository

		const result = runLot({ cwd: lot.cwd, argv: ['settings', lot.name] })

		const at = recordedAt()
		const lines = [
			`lot settings: ${lot.name}`,
			`repository ${at} pin code=${code} profiles=${profiles} policy=none`,
			`personal ${at} pin same`,
		]
		expect([result.exitCode, result.output]).toStrictEqual([0, lines.join('\n')])
	})
})
