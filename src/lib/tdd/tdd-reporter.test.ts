/**
 * The reporter keeps case titles whole under every vitest it supports (vitest 5's own key, vitest 4's chai threshold)
 * and refuses any other, and it bounds every error message it writes.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { REPORTED_MESSAGE_LIMIT, TITLE_CUT_UNKNOWN } from './tdd-reporter.constants.ts'
import TddReporter, { titleCutOf } from './tdd-reporter.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ReportedModule, TitleCut, TitleCutConfig } from './tdd.types.ts'
import type { TestModule, Vitest } from 'vitest/node'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('titleCutOf', () => {
	const CASES: Record<string, { config: TitleCutConfig; version: string; cut: TitleCut }> = {
		'a config holding vitest 5 own key → that key set to 0, chaiConfig left alone': {
			config: { taskTitleValueFormatTruncate: 40, chaiConfig: { truncateThreshold: 40 } },
			version: '5.1.2',
			cut: { taskTitleValueFormatTruncate: 0 },
		},
		'a config holding vitest 5 own key under a 4.x version → the key decides: set to 0': {
			config: { taskTitleValueFormatTruncate: 40, chaiConfig: { truncateThreshold: 40 } },
			version: '4.3.0',
			cut: { taskTitleValueFormatTruncate: 0 },
		},
		'a vitest 4 config → chaiConfig.truncateThreshold 0, its other keys kept': {
			config: { chaiConfig: { truncateThreshold: 40, showDiff: true } },
			version: '4.1.12',
			cut: { chaiConfig: { truncateThreshold: 0, showDiff: true } },
		},
		'a vitest 4 config without chaiConfig → a chaiConfig of the threshold 0 alone': {
			config: {},
			version: '4.0.0',
			cut: { chaiConfig: { truncateThreshold: 0 } },
		},
	}

	for (const [name, row] of Object.entries(CASES))
		it(name, () => {
			expect(titleCutOf({ config: row.config, version: row.version })).toEqual(row.cut)
		})

	it('a vitest with neither shape (major 3) → refused with TITLE_CUT_UNKNOWN naming its version', () => {
		expect(() => titleCutOf({ config: { chaiConfig: {} }, version: '3.2.4' })).toThrow(
			TITLE_CUT_UNKNOWN.replace('{version}', '3.2.4'),
		)
	})
})

/** A vitest of `version` whose projects hold `configs`, as it hands itself to a reporter's onInit. */
function vitestOf(params: { version: string; configs: TitleCutConfig[] }): Vitest {
	return {
		version: params.version,
		projects: params.configs.map((config) => ({ config })),
	} as unknown as Vitest
}

describe('onInit', () => {
	it('a vitest 4 of two projects → each project keeps its titles whole, its other chai keys kept', () => {
		const vitest = vitestOf({
			version: '4.1.12',
			configs: [{ chaiConfig: { showDiff: true } }, { chaiConfig: { truncateThreshold: 40 } }],
		})

		new TddReporter().onInit(vitest)

		expect(vitest.projects.map((project) => project.config.chaiConfig)).toEqual([
			{ showDiff: true, truncateThreshold: 0 },
			{ truncateThreshold: 0 },
		])
	})

	it('a vitest 3 → onInit throws TITLE_CUT_UNKNOWN naming its version', () => {
		const vitest = vitestOf({ version: '3.2.4', configs: [{ chaiConfig: {} }] })

		expect(() => new TddReporter().onInit(vitest)).toThrow(
			TITLE_CUT_UNKNOWN.replace('{version}', '3.2.4'),
		)
	})
})

/** One test module of one failed case whose error message is `message`, as vitest hands it to a reporter. */
function moduleWithMessage(message: string): TestModule {
	const testCase = {
		fullName: 'add > one plus two',
		project: { name: '' },
		location: { line: 3, column: 2 },
		result: () => ({ state: 'failed', errors: [{ name: 'AssertionError', message, stacks: [] }] }),
	}
	const testModule = {
		moduleId: '/package/src/add.test.ts',
		errors: () => [],
		children: { allTests: () => [testCase][Symbol.iterator]() },
	}
	return testModule as unknown as TestModule
}

/** The modules the reporter writes for `modules` at the end of a run, read back from its report file. */
function reportOf(modules: TestModule[]): ReportedModule[] {
	const path = join(temporaryFolder('dialecte-tdd-reporter-'), 'report.json')
	vi.stubEnv('DIALECTE_TDD_REPORT', path)
	new TddReporter().onTestRunEnd(modules)
	return JSON.parse(readFileSync(path, 'utf8')) as ReportedModule[]
}

describe('the reported error messages', () => {
	it('a 10,000-character assertion message → its first 4000 characters, then the count of the rest', () => {
		const message = 'x'.repeat(10_000)

		const [reported] = reportOf([moduleWithMessage(message)])

		expect(reported.cases[0].errors[0].message).toBe(
			`${'x'.repeat(REPORTED_MESSAGE_LIMIT)} … (6000 more characters)`,
		)
	})

	it('a message of exactly 4000 characters → kept whole, no count', () => {
		const message = 'x'.repeat(REPORTED_MESSAGE_LIMIT)

		const [reported] = reportOf([moduleWithMessage(message)])

		expect(reported.cases[0].errors[0].message).toBe(message)
	})
})
