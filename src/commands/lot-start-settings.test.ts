/**
 * The settings pin at `lot start`: refused settings stop a start and its dry run before anything is made, a real start
 * publishes one pin line in each half with its lot folder, a simulated start writes neither, and settings left in old
 * homes refuse nothing.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { briefWith } from '../../test/brief-workspace.ts'
import { FIRST_WORD, SECOND_WORD } from '../../test/forbidden-words-workspace.constants.ts'
import { configureMachine } from '../../test/forbidden-words-workspace.ts'
import { LANDING_CHANGE_REQUEST_NUMBER, LANDING_NOW } from '../../test/landing-lot.constants.ts'
import { landingLotOf, writeLandingRecord } from '../../test/landing-lot.ts'
import { changeRequestOf, landingHostOf, mergeOnOrigin } from '../../test/landing-repository.ts'
import { createdBy, createStartWorkspace, entriesOf } from '../../test/lot-start-workspace.ts'
import { LOT_NAME, START_NOW } from '../../test/lot-start.constants.ts'
import { temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { SHORT_SHA_LENGTH } from '../lib/gate-records/gate-records.constants.ts'
import { PERSONAL_RECORDS_FOLDER } from '../lib/settings-pin/settings-pin.constants.ts'
import { settingsPinOf } from '../lib/settings-pin/settings-pin.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { startLot } from './lot-start.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StartWorkspace } from '../../test/lot-start-workspace.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A config folder of the case's own holding `config.yml` with `text`. */
function usePersonalSettings(text: string): void {
	const configHome = temporaryFolder('dialecte-config-')
	writeFiles({ root: configHome, files: { 'dialecte/config.yml': text } })
	vi.stubEnv('XDG_CONFIG_HOME', configHome)
}

/** `lot start <the workspace's brief> <words>` at the start time. */
function started(params: { start: StartWorkspace; words?: string[] }): CommandResult {
	return startLot({
		cwd: params.start.cwd,
		argv: [params.start.workspace.briefPath, ...(params.words ?? [])],
		now: START_NOW,
	})
}

/** The parsed lines of a records file; undefined when there is none. */
function linesOf(file: string): unknown[] | undefined {
	if (!existsSync(file)) return undefined
	return readFileSync(file, 'utf8')
		.split('\n')
		.filter(Boolean)
		.map((line) => JSON.parse(line) as unknown)
}

/** The two settings records of the lot `name`. */
function recordsOf(params: { start: StartWorkspace; name: string }) {
	const { start, name } = params
	return {
		repository: linesOf(join(start.store, name, STORE_FILES.settings)),
		personal: linesOf(join(start.repository, '.git', PERSONAL_RECORDS_FOLDER, `${name}.jsonl`)),
	}
}

const NO_RECORDS = { repository: undefined, personal: undefined }

const ONE_PIN_EACH = {
	repository: [expect.objectContaining({ op: 'pin' })],
	personal: [expect.objectContaining({ op: 'pin' })],
}

const OUT_OF_BOUND = 'schema: 1\nload:\n  budget: 0\n'

const REFUSED_SETTINGS: {
	title: string
	arrange: (start: StartWorkspace) => void
	named: string
}[] = [
	{
		title: 'a personal value out of its bound',
		arrange: () => usePersonalSettings(OUT_OF_BOUND),
		named: 'config.yml',
	},
	{
		title: 'a project settings file that does not read',
		arrange: (start) => mkdirSync(join(start.repository, '.dialecterc')),
		named: '.dialecterc',
	},
]

const RUNS = [
	{ run: 'the start', words: [] },
	{ run: 'the dry run', words: ['--dry-run'] },
]

describe('lot start: refused settings', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	for (const settings of REFUSED_SETTINGS)
		for (const { run, words } of RUNS)
			it(`\`prepareStartChecks\` with ${settings.title} -> ${run} refused, no lot folder, no index`, () => {
				const start = createStartWorkspace()
				settings.arrange(start)

				const result = started({ start, words })

				expect({
					exitCode: result.exitCode,
					output: result.output,
					created: createdBy(start),
				}).toStrictEqual({
					exitCode: 2,
					output: expect.stringContaining(settings.named),
					created: { claims: [], lots: [], worktrees: [], storeList: undefined },
				})
			})
})

/** The lock file both lots of the settled cases hold. */
const LOCK_FILE = 'package-lock.json'

const SETTLE_RUNS = [
	{ run: 'the start', words: [], verb: 'settled' },
	{ run: 'the dry run', words: ['--dry-run'], verb: 'would settle' },
]

describe(
	'lot start: refused settings, a met lot merged',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		for (const { run, words, verb } of SETTLE_RUNS)
			it(`\`prepareStartChecks\` with refused settings -> ${run} refused and still says what it ${verb}`, () => {
				const lot = landingLotOf({ scope: [LOCK_FILE] })
				writeLandingRecord({ lot, number: LANDING_CHANGE_REQUEST_NUMBER })
				mergeOnOrigin({ repository: lot.repository, how: 'squash' })
				const { workspace } = lot
				const briefPath = join(workspace.briefFolder, 'lot-b.json')
				const brief = briefWith({
					feature: 'lot-b',
					branch: 'feat/lot-b',
					scope: [LOCK_FILE],
					lots: [{ paths: [LOCK_FILE], message: 'feat: lot b' }],
				})
				writeFileSync(briefPath, `${JSON.stringify(brief, null, 2)}\n`)
				usePersonalSettings(OUT_OF_BOUND)
				const host = landingHostOf({
					byNumber: {
						[LANDING_CHANGE_REQUEST_NUMBER]: changeRequestOf({
							number: LANDING_CHANGE_REQUEST_NUMBER,
							state: 'merged',
							head: lot.tip,
						}),
					},
				}).host

				const result = runLot({
					cwd: workspace.workspace,
					argv: ['start', briefPath, ...words],
					now: LANDING_NOW,
					host,
				})

				expect({
					exitCode: result.exitCode,
					output: result.output,
					lots: entriesOf(workspace.store),
				}).toStrictEqual({
					exitCode: 2,
					output: expect.stringMatching(
						new RegExp(
							`^${verb} ${lot.name}: merged on main at ${lot.tip.slice(0, SHORT_SHA_LENGTH)}[^]*config\\.yml`,
							'm',
						),
					),
					lots: [lot.name],
				})
			})
	},
)

describe('lot start: the pin published', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('`writeStartRecordsTo` -> one pin line in each half, published with the lot folder', () => {
		const start = createStartWorkspace()
		usePersonalSettings('schema: 1\neditor: zed\n')
		// read at the brief's repository, not at the folder the start runs from
		writeFileSync(join(start.repository, 'dialecte.json'), '{}\n')

		const result = started({ start })

		const pin = settingsPinOf({ root: start.repository })
		if ('refused' in pin) throw new Error(pin.refused)
		const head = { schema: 1, at: START_NOW.toISOString(), op: 'pin' }
		expect({
			exitCode: result.exitCode,
			...recordsOf({ start, name: LOT_NAME }),
		}).toStrictEqual({
			exitCode: 0,
			repository: [{ ...head, ...pin.repository }],
			personal: [{ ...head, ...pin.personal }],
		})
	})

	it('`writeStartRecordsTo` unable to write the personal half -> no lot folder published', () => {
		const start = createStartWorkspace()
		// a file where the personal records' folder goes
		writeFileSync(join(start.repository, '.git', PERSONAL_RECORDS_FOLDER), '')

		const result = started({ start })

		expect({
			exitCode: result.exitCode,
			published: existsSync(join(start.store, LOT_NAME)),
		}).toStrictEqual({ exitCode: 1, published: false })
	})
})

/** A simulated start, then a real one of the same brief: each exit and the records of the lot it made. */
function simulatedThenReal(start: StartWorkspace) {
	const simulated = started({ start, words: ['--simulate', 'ready'] })
	const first = entriesOf(start.store)
	const real = started({ start })
	const [realName = 'none'] = entriesOf(start.store).filter((name) => !first.includes(name))
	return {
		simulated: { exitCode: simulated.exitCode, ...recordsOf({ start, name: LOT_NAME }) },
		real: { exitCode: real.exitCode, ...recordsOf({ start, name: realName }) },
	}
}

describe('lot start --simulate: no pin', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('a simulated start -> neither file, where a real start writes both', () => {
		const start = createStartWorkspace()

		expect(simulatedThenReal(start)).toStrictEqual({
			simulated: { exitCode: 0, ...NO_RECORDS },
			real: { exitCode: 0, ...ONE_PIN_EACH },
		})
	})

	it('a simulated start with refused settings -> started with neither file, where a real start is refused', () => {
		const start = createStartWorkspace()
		usePersonalSettings(OUT_OF_BOUND)

		expect(simulatedThenReal(start)).toStrictEqual({
			simulated: { exitCode: 0, ...NO_RECORDS },
			real: { exitCode: 2, ...NO_RECORDS },
		})
	})
})

/** What an old home is named by in a refusal or a note. */
const OLD_HOME_MENTION = /forbidden|git config|consumerNames|no longer read/

describe('lot start: settings in old homes', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('a start and its dry run on a machine with a git settings key and a forbidden-words file -> accepted, no line about old homes', () => {
		const start = createStartWorkspace()
		configureMachine({ configHome: 'unset', userFileLines: [FIRST_WORD] })
		// the scratch global config `configureMachine` just pointed git at
		appendFileSync(
			String(process.env.GIT_CONFIG_GLOBAL),
			`[dialecte]\n\tconsumerNames = ${SECOND_WORD}\n`,
		)

		const dryRun = started({ start, words: ['--dry-run'] })
		const result = started({ start })

		expect({
			dryRun: { exitCode: dryRun.exitCode, mentions: OLD_HOME_MENTION.test(dryRun.output) },
			start: { exitCode: result.exitCode, mentions: OLD_HOME_MENTION.test(result.output) },
			...recordsOf({ start, name: LOT_NAME }),
		}).toStrictEqual({
			dryRun: { exitCode: 0, mentions: false },
			start: { exitCode: 0, mentions: false },
			...ONE_PIN_EACH,
		})
	})
})
