import { mkdirSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	LISTING_FILE as FILE,
	LISTING_FILE_TEXT as FILE_TEXT,
	LISTING_LOAD_ERROR_MESSAGE as LOAD_ERROR_MESSAGE,
	LISTING_PACKAGE_JSON,
} from '../../../test/case-listing-failure.constants.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { declarationOfManifest } from './package-declaration.ts'
import { readRunCases } from './select-cases.ts'

import { describe, expect, it } from 'vitest'

import type { ChangedTestFile, ReportedCase, ReportedModule } from './tdd.types.ts'

/** A package folder holding the changed test file, its real path (the run reports real paths). */
function packageRoot(): string {
	const root = realpathSync(temporaryFolder('dialecte-select-listing-'))
	mkdirSync(join(root, 'src'), { recursive: true })
	writeFileSync(join(root, FILE), FILE_TEXT)
	return root
}

/** The case `a` of file F as project `project` ran it. */
function passedIn(project: string): ReportedCase {
	return { name: 'a', state: 'passed', project, errors: [] }
}

describe('readRunCases: a file whose module in one project holds errors and no case', () => {
	it('F loads in P1 with its case and fails to load in P2 → F is unlisted with the error of P2, and no case of F is listed (L-6)', () => {
		const root = packageRoot()
		const file = join(root, FILE)
		const changed: ChangedTestFile = { file: FILE, text: FILE_TEXT, baseText: undefined }
		const modules: ReportedModule[] = [
			{ file, runner: 'vitest', errors: [], cases: [passedIn('p1')] },
			{
				file,
				runner: 'vitest',
				errors: [{ message: LOAD_ERROR_MESSAGE, frames: [] }],
				cases: [],
			},
		]

		const read = readRunCases({
			root,
			declaration: declarationOfManifest(LISTING_PACKAGE_JSON),
			modules,
			files: [changed],
			syncOutputs: { owned: [], tracked: new Set() },
		})

		expect({
			unlisted: read.unlisted.map((unlisted) => ({
				file: unlisted.file,
				message: unlisted.failure.message,
			})),
			cases: read.cases.map((listed) => `${listed.file}::${listed.name} [${listed.project}]`),
		}).toEqual({
			unlisted: [{ file: FILE, message: expect.stringContaining(LOAD_ERROR_MESSAGE) }],
			cases: [],
		})
	})
})
