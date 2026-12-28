import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { createPackageCopy } from '../../../../test/package-copy.ts'
import { temporaryFolder } from '../../../../test/scratch-repository.ts'
import { PACKAGE_COPY_TIMEOUT } from '../../../../test/test-timing.constants.ts'
import { checkRules } from '../../rules/check-rules.ts'
import { QUERY_NAMES_CACHE_FILE } from '../../rules/query-names.constants.ts'

import { describe, expect, it } from 'vitest'

import type { RulesCheck } from '../../rules/check-rules.types.ts'

const KNOWLEDGE_FOLDER = 'src/lib/knowledge'
const HELPER_FILES = [
	'test/synthetic-standard.ts',
	'test/synthetic-standard.types.ts',
	'test/synthetic-standard.constants.ts',
	'test/index-synthetic-standard.ts',
]

function summaryOf(check: RulesCheck): { errors: number; helperChecked: boolean } {
	return { errors: check.errors, helperChecked: check.files.includes(HELPER_FILES[0]) }
}

describe('the cli own rules check over its knowledge code and its test helper', () => {
	it(
		'the knowledge folder and the synthetic-standard helper → no error',
		() => {
			// `checkRules` writes its names cache into the git folder of the package it judges: a copy's
			const root = createPackageCopy({
				root: temporaryFolder('dialecte-package-copy-'),
				extraPaths: HELPER_FILES,
			})

			expect(
				summaryOf(
					checkRules({
						root,
						givenFiles: [KNOWLEDGE_FOLDER, ...HELPER_FILES],
						environment: process.env,
					}),
				),
			).toEqual({ errors: 0, helperChecked: true })
			expect(existsSync(join(root, '.git', QUERY_NAMES_CACHE_FILE))).toBe(true)
		},
		PACKAGE_COPY_TIMEOUT,
	)
})
