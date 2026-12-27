/**
 * `defaultRunnerDeps`: the factory imports none of the cli's tables, so the deps carry them. The vocabulary holds the
 * cli's own verdict words, judging stations, tiers, limits and state home (a pinned value is written out here; a
 * table the cli owns is compared with it), and the section of each station from the cli's own shipped stations page.
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { initializeRepository } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { VERDICTS_BY_STATION } from '../factory/runner/station/station-run.constants.ts'
import { createSettingsWorkspace } from '../lib/config/__tests__/settings-workspace.ts'
import { STATION_WORDS } from '../lib/events/station-event.constants.ts'
import { findPackageFolder } from '../lib/find-package-folder.ts'
import { MODEL_TIERS, VENDOR_HOSTS } from '../lib/models/model-tiers.constants.ts'
import { defaultRunnerDeps } from './runner-deps.ts'

import { describe, expect, it, onTestFinished } from 'vitest'

import type { RunnableStation, RunnerDeps } from '../factory/runner/station/station-run.types.ts'

const ENV = { XDG_STATE_HOME: '/state-home-a' }

/** Every station the walk or the runner names, and whether its end judges. */
const JUDGING: Record<string, boolean> = {
	'test-writer': false,
	'test-reviewer': true,
	implementer: false,
	'implementer-strong': false,
	reviewer: true,
	'independent-reviewer': true,
	fixer: false,
	adjudicator: false,
}

function depsOf() {
	return defaultRunnerDeps({ env: ENV, cwd: '/work', out: () => undefined })
}

describe('defaultRunnerDeps: the cli values the factory may not import', () => {
	it('the vocabulary and the state home -> the cli judging stations, verdict words, limits, tiers, alias, escape and state home', () => {
		const { vocabulary, stateHome } = depsOf()

		const judged = Object.fromEntries(
			Object.keys(JUDGING).map((station) => [station, vocabulary.judges(station)]),
		)
		expect(judged).toEqual(JUDGING)
		// the table the cli owns holds the same judging rows
		expect(
			Object.entries(STATION_WORDS)
				.filter(([, row]) => row.judges)
				.map(([station]) => station)
				.sort(),
		).toEqual(
			Object.keys(JUDGING)
				.filter((station) => JUDGING[station])
				.sort(),
		)
		// every verdict word a station's run reads is a word the station's end may carry
		const unknownWords = (Object.keys(VERDICTS_BY_STATION) as RunnableStation[]).flatMap(
			(station) =>
				VERDICTS_BY_STATION[station].words.filter(
					(word) =>
						!(STATION_WORDS[station]?.words as readonly string[] | undefined)?.includes(word),
				),
		)
		expect(unknownWords).toEqual([])
		expect(vocabulary.wordLimit).toBe(80)
		expect(vocabulary.moneyDecimals).toBe(6)
		expect(vocabulary.decimalPattern.test('0.250000')).toBe(true)
		expect(vocabulary.decimalPattern.test('1e-7')).toBe(false)
		expect(vocabulary.tiers).toEqual(MODEL_TIERS)
		expect(vocabulary.tiers.vendors.anthropic.tiers.standard.model).toBe('Sonnet 5.6')
		expect(vocabulary.hosts).toEqual(VENDOR_HOSTS)
		expect(vocabulary.modelAlias('Sonnet 5.6')).toBe('sonnet')
		expect(vocabulary.modelAlias('Sol')).toBeUndefined()
		expect(
			vocabulary.tokenTotal({ input: 10, output: 20, cacheRead: 30, cacheWrite: 40, total: 100 }),
		).toBe(100)
		expect(vocabulary.escape('a\rb')).toBe('a\\u{d}b')
		expect(stateHome.environment).toEqual(ENV)
	})

	it("the cli's own shipped stations page -> the section of a station with its tier and access lines, no other section, undefined for a name with none", () => {
		const { vocabulary } = depsOf()

		const reviewer = vocabulary.definitionOf('reviewer')
		expect(reviewer).toContain('- Tier: strong')
		expect(reviewer).toContain('- Access: review')
		expect(reviewer).not.toContain('### fixer')
		expect(vocabulary.definitionOf('adjudicator')).toBeUndefined()
		expect(vocabulary.definitionPage).toBe(
			join(findPackageFolder(), 'skills/dialecte-lot/references/stations.md'),
		)
	})
})

/** A `models` key naming the standard tier of anthropic. */
function standardModelOf(model: string): string {
	return `schema: 1\nmodels:\n  anthropic:\n    standard:\n      model: ${model}\n`
}

/** What `tiersAt` answers for `worktree`, asked by deps built in `cwd`; what it threw, so a throw fails the assertion. */
function tiersAnswerOf(params: {
	env: Record<string, string>
	cwd: string
	worktree: string
}): unknown {
	const deps = defaultRunnerDeps({ env: params.env, cwd: params.cwd, out: () => undefined })
	try {
		return deps.tiersAt({ worktree: params.worktree })
	} catch (error) {
		return error
	}
}

describe('defaultRunnerDeps tiersAt', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each<{ name: string; policy?: string; answer: unknown }>([
		{
			name: 'another repository with another mapping -> the settings of the worktree',
			answer: expect.objectContaining({
				vendors: expect.objectContaining({
					anthropic: expect.objectContaining({
						tiers: { ...MODEL_TIERS.vendors.anthropic.tiers, standard: { model: 'Haiku' } },
					}),
				}),
			}),
		},
		{
			name: 'a bound in the policy of the worktree -> settings-refused naming the key',
			policy:
				'{ "schema": 1, "bounds": { "models.anthropic.standard.model": { "oneOf": ["Sonnet"] } } }\n',
			answer: {
				refusal: 'settings-refused',
				line: expect.stringContaining('models.anthropic.standard.model: '),
			},
		},
	])('$name', ({ policy, answer }) => {
		const lot = createSettingsWorkspace({ local: standardModelOf('Haiku'), policy })
		const other = createSettingsWorkspace({ local: standardModelOf('Opus') })
		const env = lot.environment as Record<string, string>

		expect(tiersAnswerOf({ env, cwd: other.root, worktree: lot.root })).toEqual(answer)
	})
})

/** A new temp folder by its real path, a git repository when asked, its `core.hooksPath` set when given. */
function hooksWorkspaceOf(params: { isRepository: boolean; hooksPath?: string }): string {
	const folder = realpathSync(mkdtempSync(join(tmpdir(), 'dialecte-hooks-')))
	if (params.isRepository) initializeRepository({ root: folder })
	if (params.hooksPath !== undefined) {
		execFileSync('git', ['-C', folder, 'config', 'core.hooksPath', params.hooksPath])
	}
	return folder
}

describe('defaultRunnerDeps hooksFolderAt', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each<{
		name: string
		isRepository: boolean
		hooksPath?: string
		worktreeOf?(folder: string): string
		answerOf(folder: string): unknown
	}>([
		{
			name: 'a relative core.hooksPath, the deps built elsewhere -> the folder under the worktree',
			isRepository: true,
			hooksPath: '.husky/_',
			answerOf: (folder) => join(folder, '.husky', '_'),
		},
		{
			name: 'no core.hooksPath -> the hooks folder of the repository',
			isRepository: true,
			answerOf: (folder) => join(folder, '.git', 'hooks'),
		},
		{
			name: 'a folder that is no repository -> hooks-folder-unreadable',
			isRepository: false,
			answerOf: (folder) => ({
				refusal: 'hooks-folder-unreadable',
				line: expect.stringContaining(
					`the hooks folder of the worktree ${folder} could not be read: `,
				),
			}),
		},
		{
			name: 'a folder that does not exist -> undefined',
			isRepository: false,
			worktreeOf: (folder) => join(folder, 'none'),
			answerOf: () => undefined,
		},
	])('$name', ({ isRepository, hooksPath, worktreeOf, answerOf }) => {
		const folder = hooksWorkspaceOf({ isRepository, hooksPath })
		onTestFinished(() => rmSync(folder, { recursive: true, force: true }))
		const worktree = worktreeOf?.(folder) ?? folder

		expect(depsOf()).toHaveProperty('hooksFolderAt', expect.any(Function))
		expect(depsOf().hooksFolderAt({ worktree })).toEqual(answerOf(folder))
	})
})

/** The dep as the case calls it. */
type FingerprintDeps = RunnerDeps & { fingerprintAt(params: { worktree: string }): unknown }

describe('defaultRunnerDeps fingerprintAt', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a hooks folder over the bound -> fingerprint-unreadable, its line naming the worktree', () => {
		const folder = hooksWorkspaceOf({ isRepository: true, hooksPath: 'hooks' })
		onTestFinished(() => rmSync(folder, { recursive: true, force: true }))
		mkdirSync(join(folder, 'hooks'))
		for (let index = 0; index <= 2000; index += 1) {
			writeFileSync(join(folder, 'hooks', `hook-${index}`), '')
		}
		const deps = depsOf() as FingerprintDeps

		expect(deps).toHaveProperty('fingerprintAt', expect.any(Function))
		expect(deps.fingerprintAt({ worktree: folder })).toEqual({
			refusal: 'fingerprint-unreadable',
			line: `what git and npm load in the worktree ${folder} could not be read: the hooks folder holds more than 2000 entries`,
		})
	})
})
