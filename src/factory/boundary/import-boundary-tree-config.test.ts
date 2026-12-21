/**
 * The package's own lint configuration judged by oxlint itself: the overrides it prints are the ones the builder
 * makes for the package, so oxlint loads the configuration and applies the boundary.
 */
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

import { PENDING_CROSSINGS } from './import-boundary.constants.ts'
import { factoryImportOverrides } from './import-boundary.ts'

import { describe, expect, it } from 'vitest'

const PACKAGE_ROOT = join(import.meta.dirname, '..', '..', '..')
const OXLINT_BIN = join(PACKAGE_ROOT, 'node_modules', 'oxlint', 'bin', 'oxlint')
const PRINT_CONFIG_TIMEOUT = 60_000

type RulePatterns = { patterns: unknown }

describe('the package lint configuration', () => {
	it(
		'oxlint print-config in the package root -> its overrides are the builder overrides for the package and the pending crossings',
		() => {
			const run = spawnSync(process.execPath, [OXLINT_BIN, '--print-config'], {
				cwd: PACKAGE_ROOT,
				encoding: 'utf8',
				timeout: PRINT_CONFIG_TIMEOUT - 5_000,
			})
			const printed = JSON.parse(run.stdout) as {
				overrides?: Array<{
					files: string[]
					rules: { 'no-restricted-imports': [string, [RulePatterns]] }
				}>
			}

			const built = factoryImportOverrides({
				packageRoot: PACKAGE_ROOT,
				pending: PENDING_CROSSINGS,
			})

			expect(
				(printed.overrides ?? []).map((override) => ({
					files: override.files,
					patterns: override.rules['no-restricted-imports'][1][0].patterns,
				})),
			).toEqual(
				built.map((override) => {
					const rule = override.rules?.['no-restricted-imports'] as [string, RulePatterns]
					return { files: override.files, patterns: rule[1].patterns }
				}),
			)
		},
		PRINT_CONFIG_TIMEOUT,
	)
})
