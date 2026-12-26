/**
 * A tdd run measures no coverage: a run of the change's files never reaches a whole suite's threshold, so a
 * package whose config turns coverage on still runs without it.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { createVitestPackage } from '../../../test/scratch-vitest-package.ts'
import { runVitestCases } from './run-vitest-cases.ts'

import { describe, expect, it } from 'vitest'

const CONFIG_TEXT = `export default {
	test: {
		coverage: { enabled: true, provider: 'custom', customProviderModule: './coverage-provider.js' },
	},
}
`

/** A custom coverage provider that leaves `coverage.txt` in the package when it reports. */
const PROVIDER_TEXT = `import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const provider = {
	name: 'custom',
	initialize(vitest) {
		this.options = vitest.config.coverage
	},
	resolveOptions() {
		return this.options
	},
	clean() {},
	onAfterSuiteRun() {},
	generateCoverage: () => ({}),
	reportCoverage() {
		writeFileSync(join(import.meta.dirname, 'coverage.txt'), '')
	},
}

export default { getProvider: () => provider }
`

const TEST_TEXT =
	"import { expect, it } from 'vitest'\nit('adds', () => {\n\texpect(1 + 1).toBe(2)\n})\n"

describe('runVitestCases measures no coverage', { timeout: 30_000 }, () => {
	it('a config with coverage enabled → the case passes and the provider never reports', async () => {
		const root = createVitestPackage({
			files: {
				'vitest.config.js': CONFIG_TEXT,
				'coverage-provider.js': PROVIDER_TEXT,
				'add.test.ts': TEST_TEXT,
			},
		})

		await expect(
			runVitestCases({ root, files: ['add.test.ts'], filter: 'all' }),
		).resolves.toMatchObject([{ cases: [{ name: 'adds', state: 'passed' }] }])
		expect(existsSync(join(root, 'coverage.txt'))).toBe(false)
	})
})
