/** `lot settings` and its `--repin`. HOME, XDG_CONFIG_HOME and git's config are a case's own. */
import { appendFileSync, existsSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { FIRST_WORD } from '../../test/forbidden-words-workspace.constants.ts'
import { configureMachine } from '../../test/forbidden-words-workspace.ts'
import { schemaCheckOf } from '../../test/lot-session-schema.ts'
import {
	budget,
	editPolicy,
	linesOf,
	opsOf,
	pinnedLot,
	pinOf,
	record,
	recordedAt,
	recordFiles,
	textsOf,
	writeText,
} from '../../test/lot-station-settings.ts'
import { createStationLot, station, workplaceOf } from '../../test/lot-station-workspace.ts'
import { git, initializeRepository, temporaryFolder } from '../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { HOLD_SCRIPT, PID_LOCK_MODULE } from '../../test/two-writers.constants.ts'
import { startHeldChild } from '../../test/two-writers.ts'
import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { settingsPinOf } from '../lib/settings-pin/settings-pin.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { CommandResult } from '../lib/command-result.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Machine = ReturnType<typeof pinnedLot>

const START = ['start', 'implement']
/** How long the holding child keeps the station lock, under the 10 s a verb waits for it. */
const STATION_HOLD_MS = 3000
/** After the hold: appends `args[3]` to the file `args[2]`, then frees the lock. */
const APPEND_AND_RELEASE_SCRIPT = `
	const { releasePidLock } = await import(args[0])
	const { appendFileSync } = await import('node:fs')
	appendFileSync(args[2], args[3])
	releasePidLock({ lockPath: args[1] })
`
const REPIN_WORDS = ['--repin', '--by', 'person-a', '--reason', 'a new bound']
const REPINNED =
	'lot settings: {lot} re-pinned by person-a: the next station start judges the policy as it is now'

const SIGNER =
	'lot settings --by {by}: a person signs here, not an orchestrator, a lot session or a station, from the main checkout {main}'
const PLACE =
	"lot settings --by is a person's signature: run it from the main checkout {main} of the lot's repository"
const PLACEHOLDER =
	'settings: refused: --by <your name> is a placeholder, not a name: sign with your own name'
const FORBIDDEN = 'lot settings: --reason holds a forbidden word: nothing written'
const TOO_LONG = 'lot settings: --reason makes a record line over 4096 bytes: nothing written'
const SETTINGS_REFUSED = 'lot settings: the settings are refused, nothing written: {problem}'
const UNREADABLE =
	'lot settings: nothing written: {file} holds 1 line(s) that do not read: upgrade the cli, or have a person remove them'
const CLOSED = 'the lot {lot} is canceled: it takes no re-pin'

function mainOf({ lot }: Pick<Machine, 'lot'>): string {
	return realpathSync.native(lot.workspace.repository)
}

/** `lot settings <operand> <words>` from `cwd`, at the records' time. */
function settings(params: { cwd: string; operand: string; words: string[] }): CommandResult {
	const { cwd, operand, words } = params
	return runLot({ cwd, argv: ['settings', operand, ...words], now: new Date(recordedAt()) })
}

/** `lot settings <lot> <words>` from the lot's main checkout. */
function fromMain(params: { machine: Machine; words: string[] }): CommandResult {
	const { lot } = params.machine
	return settings({ cwd: lot.cwd, operand: lot.name, words: params.words })
}

function repinWords(params: { by?: string; reason?: string }): string[] {
	const { by = 'person-a', reason = 'a new bound' } = params
	return ['--repin', '--by', by, '--reason', reason]
}

type Row = {
	name: string
	line: string
	words?: string[]
	arrange?: (machine: Machine) => void
	/** The folder the call comes from and the lot as it names it; the main checkout and the lot's name otherwise. */
	from?: (machine: Machine) => { cwd: string; operand: string }
}

const REFUSED: Row[] = [
	{
		name: "a person in the lot's worktree",
		line: PLACE,
		from: ({ lot }) => ({ cwd: workplaceOf({ lot }), operand: lot.name }),
	},
	{
		name: 'a person in another linked worktree',
		line: PLACE,
		from: ({ lot }) => {
			const other = join(lot.workspace.workspace, 'other')
			git({ root: lot.workspace.repository, args: ['worktree', 'add', '-q', '-b', 'o', other] })
			return { cwd: other, operand: lot.name }
		},
	},
	{
		name: 'a person in another repository',
		line: PLACE,
		from: ({ lot }) => {
			const root = join(temporaryFolder('dialecte-other-'), 'repository')
			const cwd = initializeRepository({ root, files: { 'a.md': 'a\n' } })
			return { cwd, operand: lot.lotFolder }
		},
	},
	{ name: 'the orchestrator', line: SIGNER, words: repinWords({ by: 'orchestrator' }) },
	{ name: 'an agent label', line: SIGNER, words: repinWords({ by: 'claude' }) },
	{ name: 'a placeholder', line: PLACEHOLDER, words: repinWords({ by: '<your name>' }) },
	{
		name: 'a forbidden word in the reason',
		line: FORBIDDEN,
		words: repinWords({ reason: `for ${FIRST_WORD}` }),
		arrange: ({ userFile }) => writeText({ file: userFile, text: `${FIRST_WORD}\n` }),
	},
	{
		name: 'a reason too long for one record line',
		line: TOO_LONG,
		// 2000 characters and 4000 bytes: only a count of the line's bytes refuses it
		words: repinWords({ reason: 'é'.repeat(2_000) }),
	},
	{
		name: 'a personal value outside its policy bound',
		line: SETTINGS_REFUSED,
		arrange: budget(12),
	},
	{
		name: 'worktree settings that do not read',
		line: SETTINGS_REFUSED,
		arrange: ({ lot }) => mkdirSync(join(lot.worktree, '.dialecterc')),
	},
	{
		name: 'an unreadable record line',
		line: UNREADABLE,
		arrange: ({ lot }) => appendFileSync(recordFiles(lot).repository, '{"schema":2}\n'),
	},
]

describe('lot settings --repin: refused', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it.each(REFUSED)('$name -> refused, nothing written', ({ arrange, from, words, line }) => {
		const machine = pinnedLot()
		const { lot } = machine
		workplaceOf({ lot })
		editPolicy(machine)
		arrange?.(machine)
		const read = settingsPinOf({ root: lot.worktree })
		const problem = 'refused' in read ? read.refused : ''
		const call = from?.(machine) ?? { cwd: lot.cwd, operand: lot.name }
		const before = textsOf(lot)

		const result = settings({ ...call, words: words ?? REPIN_WORDS })

		const by = words?.[2] ?? 'person-a'
		const expected = line
			.replace('{by}', by)
			.replace('{main}', mainOf(machine))
			.replace('{file}', recordFiles(lot).repository)
			.replace('{problem}', () => problem)
		expect([result.exitCode, result.output, textsOf(lot)]).toStrictEqual([2, expected, before])
	})

	it.each([
		{ name: 'no --by', words: ['--repin', '--reason', 'a new bound'] },
		{ name: 'no --reason', words: ['--repin', '--by', 'person-a'] },
		{ name: 'a blank reason', words: repinWords({ reason: ' ' }) },
		{ name: 'a blank signer', words: repinWords({ by: ' ' }) },
		{ name: 'a reason of two lines', words: repinWords({ reason: 'a new\nbound' }) },
		{ name: '--by without --repin', words: ['--by', 'person-a'] },
	])('$name -> the usage, nothing written, where the whole re-pin is accepted', ({ words }) => {
		const machine = pinnedLot()
		workplaceOf({ lot: machine.lot })
		const before = textsOf(machine.lot)

		const result = fromMain({ machine, words })
		const after = textsOf(machine.lot)
		const whole = fromMain({ machine, words: REPIN_WORDS })

		expect([result.exitCode, result.output, after, whole.exitCode]).toStrictEqual([
			2,
			renderLotUsage(),
			before,
			0,
		])
	})

	it('a line made unreadable while another process holds station.lock -> refused once freed, no repin line', async () => {
		const machine = pinnedLot()
		const { lot } = machine
		editPolicy(machine)
		const { repository } = recordFiles(lot)
		const before = textsOf(lot)
		const line = '{"schema":2}\n'
		const folder = temporaryFolder('station-lock-held-')
		const lockPath = join(lot.lotFolder, 'station.lock')
		const held = startHeldChild({
			folder,
			hold: HOLD_SCRIPT,
			release: APPEND_AND_RELEASE_SCRIPT,
			holdMs: STATION_HOLD_MS,
			args: [PID_LOCK_MODULE, lockPath, repository, line],
		})
		await held.ready
		expect(existsSync(lockPath)).toBe(true)

		const result = fromMain({ machine, words: REPIN_WORDS })
		await held.exited

		expect([result.exitCode, result.output, textsOf(lot)]).toStrictEqual([
			2,
			UNREADABLE.replace('{file}', repository),
			{ ...before, repository: `${before.repository}${line}` },
		])
	})

	it('a canceled lot -> refused, nothing written', () => {
		const lot = createStationLot({ state: 'canceled' })
		configureMachine()
		workplaceOf({ lot })
		record({ lot, entry: { op: 'pin' } })
		const before = textsOf(lot)

		const result = settings({ cwd: lot.cwd, operand: lot.name, words: REPIN_WORDS })

		expect([result.exitCode, result.output, textsOf(lot)]).toStrictEqual([
			2,
			CLOSED.replace('{lot}', lot.name),
			before,
		])
	})
})

function recordOfRunsOnly({ lot }: Machine): void {
	writeFileSync(recordFiles(lot).repository, '')
	record({ lot, entry: { op: 'run', run: 'an-earlier-run' } })
}

/** What a station start refuses, and the ops of each half once re-pinned and started. */
const WAYS_OUT: {
	name: string
	arrange: (machine: Machine) => void
	repository: string[]
	personal: string[]
}[] = [
	{
		name: 'a changed policy',
		arrange: editPolicy,
		repository: ['pin', 'repin', 'run'],
		personal: ['pin', 'repin', 'run'],
	},
	{
		name: 'an emptied settings record',
		arrange: ({ lot }) => writeFileSync(recordFiles(lot).repository, ''),
		repository: ['repin', 'run'],
		personal: ['pin', 'repin', 'run'],
	},
	{
		name: 'a settings record of runs only',
		arrange: recordOfRunsOnly,
		repository: ['run', 'repin', 'run'],
		personal: ['pin', 'run', 'repin', 'run'],
	},
	{
		name: 'the settings record gone and the personal record there',
		arrange: ({ lot }) => rmSync(recordFiles(lot).repository),
		repository: ['repin', 'run'],
		personal: ['pin', 'repin', 'run'],
	},
]

describe('lot settings --repin: the way out', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it.each(WAYS_OUT)(
		'$name -> the start refused, a re-pin from the main checkout accepted, then the start goes on',
		({ arrange, repository, personal }) => {
			const machine = pinnedLot()
			const { lot } = machine
			arrange(machine)

			const refused = station(lot, START)
			const repinned = fromMain({ machine, words: REPIN_WORDS })
			const repinLine = linesOf(lot).repository.at(-1)
			const accepted = station(lot, START)

			const signed = { op: 'repin', by: 'person-a', reason: 'a new bound' }
			expect([
				[refused.exitCode, repinned.exitCode, accepted.exitCode],
				repinned.output,
				repinLine,
				opsOf(lot),
			]).toStrictEqual([
				[2, 0, 0],
				REPINNED.replace('{lot}', lot.name),
				{ schema: 1, at: recordedAt(), ...signed, ...pinOf(lot).repository },
				{ repository, personal },
			])
		},
	)
})

describe('lot settings: the records read', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	/** A pin, a line that does not read, a run after a personal change, a re-pin with nothing more changed. */
	function recordedLot() {
		const machine = pinnedLot()
		const { lot } = machine
		appendFileSync(recordFiles(lot).personal, 'no record\n')
		budget(5)(machine)
		record({ lot, entry: { op: 'run', run: 'run-1' } })
		record({ lot, entry: { op: 'repin', by: 'person-a', reason: 'a new bound' } })
		return machine
	}

	const TEXT = [
		'lot settings: {lot}',
		'repository {at} pin code={code} profiles={profiles} policy={policy}',
		'repository {at} run run=run-1 code={code} profiles={profiles} policy={policy}',
		'repository {at} repin code={code} profiles={profiles} policy={policy} by=person-a reason=a new bound',
		'personal {at} pin same',
		'personal {at} run run=run-1 changed',
		'personal {at} repin same',
		'personal: 1 line(s) that do not read',
	]

	it('`runLot` settings -> the repository half by its hashes, each personal record by changed or not, the unreadable line counted', () => {
		const machine = recordedLot()
		const { lot } = machine

		const result = fromMain({ machine, words: [] })

		const { code, profiles, policy } = pinOf(lot).repository
		const text = TEXT.join('\n')
			.replaceAll('{lot}', lot.name)
			.replaceAll('{at}', recordedAt())
			.replaceAll('{code}', code)
			.replaceAll('{profiles}', profiles)
			.replaceAll('{policy}', String(policy))
		expect([result.exitCode, result.output]).toStrictEqual([0, text])
	})

	it('`runLot` settings --json -> valid against its schema, no personal hash', () => {
		const machine = recordedLot()
		const { lot } = machine

		const result = settings({ cwd: workplaceOf({ lot }), operand: lot.name, words: ['--json'] })

		expect(result.exitCode).toBe(0)
		const at = recordedAt()
		expect(
			schemaCheckOf({ output: result.output, name: 'lot-settings.schema.json' }),
		).toStrictEqual({
			faults: [],
			held: {
				schema: 1,
				lot: lot.name,
				repository: linesOf(lot).repository,
				personal: [
					{ at, op: 'pin', changed: false },
					{ at, op: 'run', run: 'run-1', changed: true },
					{ at, op: 'repin', changed: false },
				],
				personalUnreadable: 1,
			},
		})
	})
})
