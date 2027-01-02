/** What each station start and end writes in the two settings records. HOME, XDG_CONFIG_HOME and git's config are a case's own. */
import { appendFileSync, chmodSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { FIRST_WORD, SECOND_WORD } from '../../test/forbidden-words-workspace.constants.ts'
import {
	budget,
	changedPolicyLot,
	editPolicy,
	linesOf,
	machineLot,
	opsOf,
	pinnedLot,
	pinOf,
	policyBoundAt,
	recordedAt,
	recordFiles,
	textsOf,
	writeText,
} from '../../test/lot-station-settings.ts'
import { RUN_TOKEN } from '../../test/lot-station-workspace.constants.ts'
import { eventsOf, station, stationOfGoneWorktree } from '../../test/lot-station-workspace.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { PERSONAL_RECORDS_FOLDER } from '../lib/settings-pin/settings-pin.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const START = ['start', 'implement']
const PINNED_OPS = { repository: ['pin'], personal: ['pin'] }
const ONE_RUN_OPS = { repository: ['pin', 'run'], personal: ['pin', 'run'] }

const REPIN_WORDS = ['--repin', '--by', 'person-a', '--reason', 'a new bound']
const STILL_REFUSED =
	'lot station start: the policy changed since the lot {lot} was pinned, nothing started; a person runs dialecte lot settings {lot} --repin --by <who> --reason <text>'
const WRITE_FAILED =
	"lot settings: {lot}: the re-pin could not be written: EACCES: permission denied, open '{file}'"

type Arrange = (machine: ReturnType<typeof pinnedLot>) => void

const OTHER_REFUSALS = [
	{
		name: 'the walk order',
		words: ['start', 'implementer', '--step', '1'],
		refusal: /^lot station: refused: \S+'s next station is /,
	},
	{
		name: 'the line limit',
		words: [...START, '--agent', 'k'.repeat(5_000)],
		refusal: /^lot station: refused: event line of \d+ bytes is over the limit of 4096 bytes$/,
	},
]

/** A change made mid-lot that a start accepts, and the halves whose hashes its run line moves. */
const ACCEPTED_ROWS: { name: string; edit: Arrange; changed: string[] }[] = [
	{ name: 'nothing changed -> one run line in each half', edit: () => {}, changed: [] },
	{
		name: 'a changed personal value -> accepted and recorded',
		edit: budget(5),
		changed: ['personal'],
	},
	{
		name: 'changed committed settings -> accepted and recorded',
		edit: ({ lot }) => writeFileSync(join(lot.worktree, 'dialecte.json'), '{}\n'),
		changed: ['code'],
	},
	{
		name: 'an unreadable line in the personal record -> accepted',
		edit: ({ lot }) => appendFileSync(recordFiles(lot).personal, 'no record\n'),
		changed: [],
	},
]

describe('lot station start: the records written', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it.each(ACCEPTED_ROWS)('`writeStation` with $name', ({ edit, changed }) => {
		const machine = pinnedLot()
		const { lot } = machine
		const pinned = pinOf(lot)
		edit(machine)
		const now = pinOf(lot)

		const result = station(lot, START)

		const run = eventsOf(lot).at(-1)?.run
		const head = { schema: 1, at: expect.any(String), op: 'run', run }
		const first = { schema: 1, at: recordedAt(), op: 'pin' }
		const before: Record<string, unknown> = { ...pinned.repository, ...pinned.personal }
		const after = Object.entries({ ...now.repository, ...now.personal })
		const moved = after.filter(([key, hash]) => before[key] !== hash).map(([key]) => key)
		expect([result.exitCode, moved, linesOf(lot)]).toStrictEqual([
			0,
			changed,
			{
				repository: [
					{ ...first, ...pinned.repository },
					{ ...head, ...now.repository },
				],
				personal: [
					{ ...first, ...pinned.personal },
					{ ...head, ...now.personal },
				],
			},
		])
	})

	it('`writeStation` with a git settings key and a forbidden-words file added mid-lot -> accepted, neither recorded, no line about old homes', () => {
		const { lot, userFile } = pinnedLot({ configHome: 'unset' })
		writeText({ file: userFile, text: `${FIRST_WORD}\n` })
		const gitSettings = `[dialecte]\n\tconsumerNames = ${SECOND_WORD}\n`
		appendFileSync(String(process.env.GIT_CONFIG_GLOBAL), gitSettings)

		const result = station(lot, START)

		const [pin, run] = linesOf(lot).personal
		const mentions = /forbidden|git config|consumerNames|no longer read/.test(result.output)
		expect([result.exitCode, mentions, opsOf(lot), run?.personal]).toStrictEqual([
			0,
			false,
			ONE_RUN_OPS,
			pin?.personal,
		])
	})

	it.each(OTHER_REFUSALS)(
		'a start refused by $name -> both files unchanged, where the next start adds its run',
		({ words, refusal }) => {
			const { lot } = pinnedLot()
			const before = textsOf(lot)

			const refused = station(lot, words)
			const afterRefusal = textsOf(lot)
			const accepted = station(lot, START)

			const exits = [refused.exitCode, accepted.exitCode]
			expect([exits, refused.output, afterRefusal, opsOf(lot)]).toStrictEqual([
				[2, 0],
				expect.stringMatching(refusal),
				before,
				ONE_RUN_OPS,
			])
		},
	)

	it('`writeStation` unable to append the personal half -> the start fails, no event', () => {
		const { lot } = machineLot()
		// a file where the personal records' folder goes
		writeFileSync(join(lot.workspace.repository, '.git', PERSONAL_RECORDS_FOLDER), '')

		const result = station(lot, START)

		const failed = /^lot station: the event could not be written in \S+events\.jsonl: /
		expect([result.exitCode, result.output, eventsOf(lot)]).toStrictEqual([
			1,
			expect.stringMatching(failed),
			[],
		])
	})

	it('`--repin` unable to append the personal half -> failed, no repin line, the next start still refused', () => {
		const { lot } = changedPolicyLot()
		const { personal } = recordFiles(lot)
		chmodSync(personal, 0o400)
		const before = textsOf(lot)

		const words = ['settings', lot.name, ...REPIN_WORDS]
		const result = runLot({ cwd: lot.cwd, argv: words, now: new Date(recordedAt()) })
		const after = textsOf(lot)
		const next = station(lot, START)

		const line = WRITE_FAILED.replace('{lot}', lot.name).replace('{file}', realpathSync(personal))
		const refused = STILL_REFUSED.replaceAll('{lot}', lot.name)
		const seen = [result.exitCode, result.output, after, next.exitCode, next.output]
		expect(seen).toStrictEqual([1, line, before, 2, refused])
	})

	it('a simulated lot and a real one each start a station, the simulated one under refused settings -> the real one writes, the simulated one neither file', () => {
		const real = machineLot().lot
		const realStart = station(real, START)
		const realOps = opsOf(real)
		const machine = machineLot({ simulated: true })
		const simulated = machine.lot
		writeText({ file: machine.policyFile, text: policyBoundAt(8) })
		budget(12)(machine)

		const simulatedStart = station(simulated, START)

		const exits = [realStart.exitCode, simulatedStart.exitCode]
		expect([exits, realOps, textsOf(simulated)]).toStrictEqual([
			[0, 0],
			ONE_RUN_OPS,
			{ repository: undefined, personal: undefined },
		])
	})

	it.each([
		{ name: 'no settings record', arrange: () => machineLot() },
		{ name: 'both records deleted', arrange: () => changedPolicyLot({ unrecorded: true }) },
	])('a first station start with $name -> pinned there, then its run', ({ arrange }) => {
		const { lot } = arrange()

		const result = station(lot, START)

		const pinned = pinOf(lot)
		const run = eventsOf(lot).at(-1)?.run
		const head = { schema: 1, at: expect.any(String) }
		expect([result.exitCode, linesOf(lot)]).toStrictEqual([
			0,
			{
				repository: [
					{ ...head, op: 'pin', ...pinned.repository },
					{ ...head, op: 'run', run, ...pinned.repository },
				],
				personal: [
					{ ...head, op: 'pin', ...pinned.personal },
					{ ...head, op: 'run', run, ...pinned.personal },
				],
			},
		])
	})

	it.each([
		{
			name: 'a first start, the next one with it pinning',
			arrange: () => machineLot(),
			expected: { exits: [0, 0], events: 2, after: ONE_RUN_OPS },
		},
		{
			name: 'a pinned lot under a changed policy, refused once the folder is back',
			arrange: () => changedPolicyLot(),
			expected: { exits: [0, 2], events: 1, after: PINNED_OPS },
		},
	])('a worktree folder gone, $name -> started, neither file written', ({ arrange, expected }) => {
		const { lot } = arrange()
		const before = textsOf(lot)
		rmSync(lot.worktree, { recursive: true })

		const gone = stationOfGoneWorktree({ lot, words: START })
		const whileGone = textsOf(lot)
		const back = station(lot, START)

		const exits = [gone.exitCode, back.exitCode]
		const seen = { exits, events: eventsOf(lot).length, whileGone, after: opsOf(lot) }
		expect(seen).toStrictEqual({ ...expected, whileGone: before })
	})

	it('a station end after a policy change -> recorded as before, no line added', () => {
		const machine = pinnedLot()
		const { lot } = machine
		const started = station(lot, START)
		const afterStart = textsOf(lot)
		editPolicy(machine)

		const ended = station(lot, ['end', 'implement', '--run', RUN_TOKEN])

		const exits = [started.exitCode, ended.exitCode]
		const last = eventsOf(lot).at(-1)?.kind
		expect([exits, last, opsOf(lot), textsOf(lot)]).toStrictEqual([
			[0, 0],
			'station.end',
			ONE_RUN_OPS,
			afterStart,
		])
	})
})
