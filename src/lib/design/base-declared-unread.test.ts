/** `recordBaseDeclared`: a base whose package.json git cannot read writes no snapshot, and the earlier one stays. */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { deleteBlobObject } from '../../../test/blob-gone.ts'
import {
	createScratchRepository,
	git,
	isolateGitConfig,
	temporaryFolder,
} from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { recordBaseDeclared } from './base-declared.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const EARLIER_SNAPSHOT = `{
  "schema": 1,
  "ref": "main",
  "commit": "0000000000000000000000000000000000000001",
  "globs": [
    "src/earlier/**"
  ]
}
`

/** The files of `folder` with their text, after `record` ran. */
function filesAfter(params: { folder: string; record: () => void }): Record<string, string> {
	params.record()
	return Object.fromEntries(
		readdirSync(params.folder).map((name) => [
			name,
			readFileSync(join(params.folder, name), 'utf8'),
		]),
	)
}

const SNAPSHOT_CASES = {
	'G3: the base lists package.json but its blob is gone, an earlier snapshot held -> no snapshot written, the earlier one kept as it was':
		{
			prepare: () => {
				isolateGitConfig()
				const root = createScratchRepository({
					'package.json': `${JSON.stringify({ name: 'snapshot-blob-gone', dialecte: { risk: { high: ['src/gone/**'] } } })}\n`,
				})
				deleteBlobObject({
					root,
					commit: git({ root, args: ['rev-parse', 'main'] }).trim(),
					path: 'package.json',
				})
				const lotFolder = temporaryFolder('dialecte-base-declared-')
				mkdirSync(lotFolder, { recursive: true })
				writeFileSync(join(lotFolder, 'base-declared.json'), EARLIER_SNAPSHOT)
				return { root, lotFolder }
			},
			expected: { 'base-declared.json': EARLIER_SNAPSHOT },
		},
}

describe(
	'recordBaseDeclared: a base that cannot be read',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each(Object.entries(SNAPSHOT_CASES))('%s', (_title, row) => {
			const { root, lotFolder } = row.prepare()

			expect(
				filesAfter({
					folder: lotFolder,
					record: () => recordBaseDeclared({ lotFolder, root, ref: 'main' }),
				}),
			).toEqual(row.expected)
		})
	},
)
