/**
 * `runner run` and the personal key `models`: the settings are read at each run, at the lot's worktree (a repository
 * of its own here, with its `.dialecterc.local` and policy file), and a refused one starts nothing.
 */
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { SUITE_GIT_CONFIG_FILE } from '../../test/git-environment.constants.ts'
import {
	caseEventsOf,
	commitStationLot,
	createStationLot,
	recordWalkUpTo,
	workplaceOf,
} from '../../test/lot-station-workspace.ts'
import {
	createScratchRepository,
	initializeRepository,
	temporaryFolder,
} from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { END_TURN } from '../factory/runner/__tests__/chat-kit.ts'
import { fakeClaudeRowOf } from '../factory/runner/__tests__/fake-agent-row.ts'
import { lockFilesOf } from '../factory/runner/__tests__/lifecycle-kit.ts'
import { shortStateHome } from '../factory/runner/__tests__/relay-kit.ts'
import { primeFixtureOf } from '../factory/runner/__tests__/station-kit.ts'
import { runStation } from '../factory/runner/station/run-station.ts'
import { MODELS_DEFINITION } from '../lib/command-map/definitions/models.constants.ts'
import { appendStoreList } from '../lib/store/store-list.ts'
import { runnerFaultsOf, shownOf, verbOf } from './__tests__/runner-verb-case.ts'
import { pickOf } from './__tests__/station-case.ts'
import { defaultRunnerDeps } from './runner-deps.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'
import type { FakeAgent } from '../factory/runner/__tests__/fake-agent-row.ts'
import type { VerbAnswer } from './__tests__/runner-verb-case.ts'

/** A lot at its first station, a fake agent, the person's config folder and a state home. */
type TiersCase = {
	lot: StationLot
	fake: FakeAgent
	configHome: string
	run(params: { argv: string[]; cwd?: string }): Promise<VerbAnswer>
	/** The session lock files under the case's state home. */
	locks(): readonly string[]
}

const disposals: (() => void)[] = []

afterEach(() => {
	vi.unstubAllEnvs()
	for (const dispose of disposals.splice(0)) dispose()
})

/** Ignores the local file of a repository, as a set-up one does. */
function ignoreLocalFile(root: string): void {
	mkdirSync(join(root, '.git', 'info'), { recursive: true })
	appendFileSync(join(root, '.git', 'info', 'exclude'), '/.dialecterc.local*\n')
}

function tiersCaseOf(params: { configHome?: string } = {}): TiersCase {
	const lot = createStationLot()
	initializeRepository({ root: lot.worktree })
	ignoreLocalFile(lot.worktree)
	workplaceOf({ lot })
	recordWalkUpTo({ lot, station: 'test-writer', step: 1 })
	const turn = { steps: [{ kind: 'chunk' as const, text: 'done' }], end: END_TURN }
	const fake = fakeClaudeRowOf({ script: { turns: [turn] } })
	const home = shortStateHome()
	const configHome = params.configHome ?? temporaryFolder('dialecte-config-home-')
	disposals.push(home.dispose, fake.dispose)
	function run(params: { argv: string[]; cwd?: string }): Promise<VerbAnswer> {
		return verbOf({
			argv: params.argv,
			home: home.path,
			cwd: params.cwd ?? lot.worktree,
			env: { XDG_CONFIG_HOME: configHome },
			deps: ({ base }) => ({ ...base, rows: { acp: [fake.row], print: [] } }),
		})
	}
	return { lot, fake, configHome, run, locks: () => lockFilesOf(home.path) }
}

/** A `models` key naming the tiers of anthropic given. */
function modelsOf(tiers: Record<string, string>): string {
	const rows = Object.entries(tiers).map(([tier, model]) => `    ${tier}:\n      model: ${model}\n`)
	return `schema: 1\nmodels:\n  anthropic:\n${rows.join('')}`
}

/** Writes the person's `config.yml`. */
function writePersonal(params: { configHome: string; text: string }): void {
	mkdirSync(join(params.configHome, 'dialecte'), { recursive: true })
	writeFileSync(join(params.configHome, 'dialecte', 'config.yml'), params.text)
}

/** Writes the policy file of the repository at `root`, bounding the standard model of anthropic to `Sonnet`. */
function writeBound(root: string): void {
	writeFileSync(
		join(root, '.git', 'dialecte-policy.json'),
		'{ "schema": 1, "bounds": { "models.anthropic.standard.model": { "oneOf": ["Sonnet"] } } }\n',
	)
}

/** The models of the `station.start` events of the lot, in order. */
function startedModelsOf(lot: StationLot): unknown[] {
	return caseEventsOf(lot)
		.filter((event) => event.kind === 'station.start')
		.map((event) => pickOf({ event, keys: ['model'] }).model)
}

/** How many agents the fake started. */
function agentStartsOf(fake: FakeAgent): number {
	return fake.log().filter((entry) => entry.kind === 'start').length
}

/** The line of a refusal of `file` on the bounded key (the key's value is on line 2 of the settings file). */
function boundLineOf(file: string): unknown {
	return expect.stringContaining(`${file}:2: models.anthropic.standard.model: `)
}

describe(
	'runner run: a tier named in the personal settings',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('a version written in the key -> the station records the family, the started line prints it', async () => {
			const { lot, configHome, run } = tiersCaseOf()
			writePersonal({ configHome, text: modelsOf({ standard: 'Haiku 9.9' }) })

			const answer = await run({ argv: ['run', lot.name] })

			expect(startedModelsOf(lot)).toEqual(['haiku'])
			expect(shownOf(answer).stdout[0]).toMatch(/\(tier standard, model haiku\)$/)
		})

		it('the settings rewritten between two runs of one lot -> the second run takes the new mapping', async () => {
			const { lot, configHome, run } = tiersCaseOf()
			writePersonal({ configHome, text: modelsOf({ standard: 'Haiku', strong: 'Haiku' }) })
			await run({ argv: ['run', lot.name] })
			recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
			writePersonal({ configHome, text: modelsOf({ standard: 'Opus', strong: 'Sonnet' }) })

			await run({ argv: ['run', lot.name] })

			expect(startedModelsOf(lot)).toEqual(['haiku', 'sonnet'])
		})
	},
)

describe('runner run: settings refused after a first run', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each<{
		name: string
		argv: string[]
		personal: string
		shown(params: { answer: VerbAnswer; personalFile: string }): void
	}>([
		{
			name: 'a value outside its policy bound -> exit 2 and the refused line',
			argv: [],
			personal: modelsOf({ standard: 'Haiku' }),
			shown: ({ answer, personalFile }) => {
				expect(shownOf(answer)).toEqual({
					exitCode: 2,
					stdout: [],
					stderr: [boundLineOf(personalFile)],
				})
				expect(shownOf(answer).stderr[0]).toMatch(/^runner: refused: /)
			},
		},
		{
			name: 'a refused file -> exit 2 and the refused line',
			argv: [],
			personal: 'schema: 1\nmodels: 3\n',
			shown: ({ answer, personalFile }) => {
				expect(shownOf(answer)).toEqual({
					exitCode: 2,
					stdout: [],
					stderr: [
						`runner: refused: ${personalFile}:2: models: 'models' must be a mapping of vendors`,
					],
				})
			},
		},
		{
			name: 'a value outside its policy bound with --json -> the refusal object',
			argv: ['--json'],
			personal: modelsOf({ standard: 'Haiku' }),
			shown: ({ answer, personalFile }) => {
				expect(answer.exitCode).toBe(2)
				expect(runnerFaultsOf(answer.output)).toEqual([])
				expect(JSON.parse(answer.output)).toEqual({
					schema: 1,
					kind: 'refusal',
					refusal: 'settings-refused',
					line: boundLineOf(personalFile),
				})
			},
		},
	])('$name, no agent started, no event written', async ({ argv, personal, shown }) => {
		const { lot, fake, configHome, run, locks } = tiersCaseOf()
		await run({ argv: ['run', lot.name] })
		expect(agentStartsOf(fake)).toBe(1)
		recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
		const before = { events: caseEventsOf(lot).length, agents: agentStartsOf(fake) }
		writeBound(lot.worktree)
		writePersonal({ configHome, text: personal })

		const answer = await run({ argv: ['run', lot.name, ...argv] })

		shown({ answer, personalFile: join(configHome, 'dialecte', 'config.yml') })
		expect({ events: caseEventsOf(lot).length, agents: agentStartsOf(fake) }).toEqual(before)
		expect(locks()).toEqual([])
	})

	it('runner list with a refused personal file -> answered as before', async () => {
		const { configHome, run } = tiersCaseOf()
		const first = await run({ argv: ['list'] })
		writePersonal({ configHome, text: 'schema: 1\nmodels: 3\n' })

		const second = await run({ argv: ['list'] })
		const after = shownOf(second)

		expect([after, after.exitCode]).toEqual([shownOf(first), 0])
	})
})

describe('runStation: a lot without a worktree', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('refused settings where the run is typed -> no-worktree all the same', async () => {
		const cwd = createScratchRepository()
		const configHome = temporaryFolder('dialecte-config-home-')
		writePersonal({ configHome, text: 'schema: 1\nmodels: 3\n' })
		const env = { ...process.env, XDG_CONFIG_HOME: configHome }
		const base = defaultRunnerDeps({ env, cwd, out: () => undefined })
		const deps = { ...base, prime: () => primeFixtureOf({ worktree: null }) }

		const answer = await runStation({ lot: 'lot-a', cwd, deps, onStarted: () => undefined })

		expect(answer).toEqual({
			refusal: 'no-worktree',
			line: 'the lot lot-a has no worktree to run a station in',
		})
	})
})

describe('runner run: a lot whose worktree folder is gone', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each<{ name: string; close(lot: StationLot): void; refusal: string }>([
		{ name: 'a committed lot', close: commitStationLot, refusal: 'no-station-to-run' },
		{ name: 'an open lot', close: () => undefined, refusal: 'agent-refused' },
	])('$name -> exit 2 with the $refusal object, no agent', async ({ close, refusal }) => {
		const { lot, fake, configHome, run } = tiersCaseOf()
		close(lot)
		rmSync(lot.worktree, { recursive: true })
		// a package above the missing folder and a refused personal file: reading any settings would show
		writeFileSync(join(lot.worktree, '..', 'package.json'), '{}')
		writePersonal({ configHome, text: 'schema: 1\nmodels: 3\n' })

		// a throw is the answer too, so that it fails the assertion
		const answer = await run({ argv: ['run', lot.name, '--json'], cwd: lot.cwd }).catch(
			(error: unknown) => ({ exitCode: 1, output: String(error) }),
		)

		expect(answer).toMatchObject({ exitCode: 2 })
		expect(JSON.parse(answer.output)).toMatchObject({ kind: 'refusal', refusal })
		expect(agentStartsOf(fake)).toBe(0)
	})
})

describe('runner run typed in another repository', { timeout: STORE_CASE_TIMEOUT }, () => {
	/** Another checkout with its own mapping, ignored as the lot's is. */
	function otherRepositoryOf(): string {
		const root = createScratchRepository()
		ignoreLocalFile(root)
		writeFileSync(join(root, '.dialecterc.local'), modelsOf({ standard: 'Opus' }))
		return root
	}

	it('each checkout names another model -> the station takes the one of the lot worktree', async () => {
		const { lot, run } = tiersCaseOf()
		writeFileSync(join(lot.worktree, '.dialecterc.local'), modelsOf({ standard: 'Haiku' }))

		await run({ argv: ['run', lot.name], cwd: otherRepositoryOf() })

		expect(startedModelsOf(lot)).toEqual(['haiku'])
	})

	it('a bound in the policy of the lot -> it applies, nothing started', async () => {
		const { lot, fake, run } = tiersCaseOf()
		writeFileSync(join(lot.worktree, '.dialecterc.local'), modelsOf({ standard: 'Haiku' }))
		writeBound(lot.worktree)

		const answer = await run({ argv: ['run', lot.name, '--json'], cwd: otherRepositoryOf() })

		expect(JSON.parse(answer.output)).toMatchObject({ refusal: 'settings-refused' })
		expect({ models: startedModelsOf(lot), agents: agentStartsOf(fake) }).toEqual({
			models: [],
			agents: 0,
		})
	})
})

/**
 * A lot run as on a person's machine with settings left in old homes: a HOME of its own holding the global git
 * config with `dialecte.forbiddenWords`, the config folder under it with the forbidden-words file.
 */
function oldHomesCaseOf(): TiersCase & { personalFile: string } {
	const home = temporaryFolder('dialecte-home-')
	const configHome = join(home, '.config')
	const folder = join(configHome, 'dialecte')
	const tiers = tiersCaseOf({ configHome })
	mkdirSync(folder, { recursive: true })
	writeFileSync(join(folder, 'forbidden-words'), 'zzbeta\n')
	writeFileSync(
		join(home, '.gitconfig'),
		`[include]\n\tpath = ${SUITE_GIT_CONFIG_FILE}\n[dialecte]\n\tforbiddenWords = zzalpha\n`,
	)
	vi.stubEnv('HOME', home)
	vi.stubEnv('XDG_CONFIG_HOME', configHome)
	vi.stubEnv('GIT_CONFIG_GLOBAL', undefined)
	// the store list lives in the config folder: the case's own one holds the lot's store too
	appendStoreList({ store: tiers.lot.workspace.store })
	return { ...tiers, personalFile: join(folder, 'config.yml') }
}

/** What an old home is named by in a refusal or a note. */
const OLD_HOME_MENTION = /forbidden|git config|no longer read/

describe('runner run with settings in old homes', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each<{ name: string; personal: string; model: string }>([
		{ name: 'no models key -> the release tier', personal: 'schema: 1\n', model: 'sonnet' },
		{
			name: 'a models key -> its mapping',
			personal: modelsOf({ standard: 'Haiku' }),
			model: 'haiku',
		},
	])('$name, exit 0, nothing said of the old homes', async ({ personal, model }) => {
		const { lot, configHome, run } = oldHomesCaseOf()
		writePersonal({ configHome, text: personal })

		const answer = await run({ argv: ['run', lot.name] })

		const { exitCode, stdout, stderr } = shownOf(answer)
		expect({ exitCode, stderr, models: startedModelsOf(lot) }).toEqual({
			exitCode: 0,
			stderr: [],
			models: [model],
		})
		expect(stdout.join('\n')).not.toMatch(OLD_HOME_MENTION)
	})

	it.each<{ name: string; write(personalFile: string): void; refused: string }>([
		{
			name: 'a bad value',
			write: (personalFile) => writeFileSync(personalFile, 'schema: 1\nmodels: 3\n'),
			refused: ":2: models: 'models' must be a mapping of vendors",
		},
		{
			name: 'an unreadable file (a folder in its place)',
			write: (personalFile) => mkdirSync(personalFile),
			refused: ':0: cannot be read: ',
		},
	])('$name -> refused naming the file, the old homes left out', async ({ write, refused }) => {
		const { lot, fake, personalFile, run } = oldHomesCaseOf()
		write(personalFile)

		const answer = await run({ argv: ['run', lot.name] })

		const { exitCode, stderr } = shownOf(answer)
		expect({ exitCode, lines: stderr.length, agents: agentStartsOf(fake) }).toEqual({
			exitCode: 2,
			lines: 1,
			agents: 0,
		})
		expect(stderr[0]).toContain(`runner: refused: ${personalFile}${refused}`)
		expect(stderr[0]).not.toMatch(OLD_HOME_MENTION)
	})
})

describe('the help of dialecte models', () => {
	it.each([
		{ said: 'that the key replaces a tier for runner run', pattern: /runner run/ },
		{ said: 'the key by name', pattern: /\bmodels\b/ },
		{ said: 'that the family is what the agent is given', pattern: /family/ },
		{ said: 'that a version changes nothing', pattern: /version/ },
		{ said: 'that a policy oneOf bounds the text', pattern: /oneOf/ },
		{ said: 'which vendor a pinned profile reads', pattern: /anthropic/ },
	])('its notes say $said', ({ pattern }) => {
		const notes: readonly string[] = MODELS_DEFINITION.entry.notes ?? []

		expect(notes.join(' ')).toMatch(pattern)
	})
})
