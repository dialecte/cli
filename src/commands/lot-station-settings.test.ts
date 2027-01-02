/** The settings pin at each station start. HOME, XDG_CONFIG_HOME and git's config are a case's own. */
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { configureMachine } from '../../test/forbidden-words-workspace.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import {
	budget,
	editPolicy,
	opsOf,
	pinnedLot,
	policyBoundAt,
	policyFileOf,
	record,
	recordFiles,
	textsOf,
	writeText,
} from '../../test/lot-station-settings.ts'
import { eventsOf } from '../../test/lot-station-workspace.ts'
import { LANDED_NUMBER, VERB_NOW } from '../../test/reopen-lot.constants.ts'
import { reopenableLot, reopenHost, startIn } from '../../test/reopen-lot.ts'
import { approvedQueuedHost, refusedCase, reopenWords } from '../../test/reopen-station.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { settingsPinOf } from '../lib/settings-pin/settings-pin.ts'
import { REOPEN_LINES } from '../lib/store/reopen-lot.constants.ts'
import { lotStation } from './lot-station.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const START = ['start', 'implement']
const ONE_RUN_OPS = { repository: ['pin', 'run'], personal: ['pin', 'run'] }

const REPIN = 'a person runs dialecte lot settings {lot} --repin --by <who> --reason <text>'
const POLICY_CHANGED = `lot station start: the policy changed since the lot {lot} was pinned, nothing started; ${REPIN}`
const NO_PIN = `lot station start: {file} holds no pin, so nothing can be compared, nothing started; ${REPIN}`
const UNREADABLE =
	'lot station start: nothing started: {file} holds 1 line(s) that do not read: upgrade the cli, or have a person remove them'
const SETTINGS_REFUSED = 'lot station start: the settings are refused, nothing started: {problem}'

type Machine = ReturnType<typeof pinnedLot>
type Arrange = (machine: Machine) => void
type Refusals = { line: string; arrangements: Record<string, Arrange> }

function filled(params: {
	template: string
	lot: Parameters<typeof recordFiles>[0]
	problem?: string
}): string {
	const { template, lot, problem = '' } = params
	return template
		.replaceAll('{lot}', lot.name)
		.replace('{file}', recordFiles(lot).repository)
		.replace('{problem}', problem)
}

/** One refused row per arrangement, named by what it does, all expecting `line`. */
function refusedWith({ line, arrangements }: Refusals) {
	return Object.entries(arrangements).map(([name, arrange]) => ({ name, line, arrange }))
}

function repinnedBefore(machine: Machine): void {
	const { lot, policyFile } = machine
	editPolicy(machine)
	record({ lot, entry: { op: 'repin', by: 'someone', reason: 'a new bound' } })
	writeText({ file: policyFile, text: policyBoundAt(8) })
}

function pinnedWithoutPolicy({ lot, policyFile }: Machine): void {
	rmSync(policyFile)
	rmSync(recordFiles(lot).repository)
	record({ lot, entry: { op: 'pin' } })
	writeText({ file: policyFile, text: policyBoundAt(8) })
}

function recordOfRunsOnly({ lot }: Machine): void {
	rmSync(recordFiles(lot).repository)
	record({ lot, entry: { op: 'run', run: 'an-earlier-run' } })
}

const REFUSED_ROWS = [
	...refusedWith({
		line: SETTINGS_REFUSED,
		arrangements: {
			'a personal value outside its policy bound mid-lot': budget(12),
			'worktree settings that do not read': ({ lot }) =>
				mkdirSync(join(lot.worktree, '.dialecterc')),
		},
	}),
	...refusedWith({
		line: POLICY_CHANGED,
		arrangements: {
			'a policy added mid-lot': pinnedWithoutPolicy,
			'a policy edited mid-lot': editPolicy,
			'a policy removed mid-lot': ({ policyFile }) => rmSync(policyFile),
			'the policy of the first pin after a re-pin of another (the older pin never rules)':
				repinnedBefore,
		},
	}),
	...refusedWith({
		line: UNREADABLE,
		arrangements: {
			'a torn line after the pin (the older pin never rules)': ({ lot }) =>
				appendFileSync(recordFiles(lot).repository, '{"schema":1,"op":"repin"'),
			'a re-pin line of an unknown schema (the older pin never rules)': ({ lot }) =>
				appendFileSync(recordFiles(lot).repository, '{"schema":2,"op":"repin"}\n'),
		},
	}),
	...refusedWith({
		line: NO_PIN,
		arrangements: {
			'an emptied settings record (no pin)': ({ lot }) =>
				writeFileSync(recordFiles(lot).repository, ''),
			'a settings record of runs only (no pin)': recordOfRunsOnly,
			'the settings record gone and the personal record there (no pin)': ({ lot }) =>
				rmSync(recordFiles(lot).repository),
		},
	}),
]

describe('lot station start: refused by the pin', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it.each(REFUSED_ROWS)('`startChecksOf` with $name -> refused', ({ arrange, line }) => {
		const machine = pinnedLot()
		const { lot } = machine
		arrange(machine)
		// the refusal of the settings themselves is the reader's own text
		const read = settingsPinOf({ root: lot.worktree })
		const problem = 'refused' in read ? read.refused : ''
		const before = textsOf(lot)

		// typed from the repository: the settings are the worktree's, whatever folder the call comes from
		const result = lotStation({ cwd: lot.cwd, argv: [lot.name, ...START] })

		expect([result.exitCode, result.output, eventsOf(lot).length, textsOf(lot)]).toStrictEqual([
			2,
			filled({ template: line, lot, problem }),
			0,
			before,
		])
	})
})

/** A landed lot, pinned under the policy bound of 8, its next start a `--reopen`. */
function reopenPinnedLot() {
	const lot = { ...reopenableLot(), name: LOT_NAME }
	configureMachine()
	writeText({ file: policyFileOf(lot), text: policyBoundAt(8) })
	record({ lot, entry: { op: 'pin' } })
	return lot
}

describe('lot station start --reopen and the pin', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('`startChecksOf` with a policy edited mid-lot -> a `--reopen` start refused, no reopen, no host call', () => {
		const lot = reopenPinnedLot()
		writeText({ file: policyFileOf(lot), text: policyBoundAt(9) })
		const before = textsOf(lot)

		const { observed, expected } = refusedCase({
			lot,
			words: reopenWords(),
			lines: [{ template: POLICY_CHANGED, values: { lot: lot.name } }],
			state: 'ready',
			host: { recording: approvedQueuedHost({ lot }), calls: [] },
		})

		expect([observed, textsOf(lot)]).toStrictEqual([expected, before])
	})

	it('a start refused by the reopen step -> both files unchanged, where the next one adds its run', () => {
		const lot = reopenPinnedLot()
		const before = textsOf(lot)
		const number = String(LANDED_NUMBER)
		const refusing = approvedQueuedHost({ lot, refusals: { draftChangeRequest: 'denied' } })
		const { observed, expected } = refusedCase({
			lot,
			words: reopenWords(),
			exitCode: 1,
			lines: [{ template: REOPEN_LINES.queueRefused, values: { number, reason: 'denied' } }],
			state: 'ready',
			host: {
				recording: refusing,
				calls: [`read ${number}`, 'draftChangeRequest refused'],
			},
		})
		const afterRefusal = textsOf(lot)

		const { host } = reopenHost({ head: lot.head, draft: false, queued: true })
		const accepted = startIn({ lot, words: reopenWords(), now: VERB_NOW, host })

		expect([observed, afterRefusal, accepted.exitCode, opsOf(lot)]).toStrictEqual([
			expected,
			before,
			0,
			ONE_RUN_OPS,
		])
	})
})
