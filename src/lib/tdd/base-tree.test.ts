import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

import { commitFiles } from '../../../test/rules-lot-worktree.ts'
import {
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { copyBaseTree } from './base-tree.ts'

import { describe, expect, it } from 'vitest'

const PACKAGE_PATH = 'packages/demo'
/** What a caller's folder may hold before the copy, as the scratch folder of a base collect does. */
const MARKER = { 'scratch.json': '{}\n' }

function headOf(root: string): string {
	return git({ root, args: ['rev-parse', 'HEAD'] }).trim()
}

/** Every file under `folder`, its path from there, with its text. */
function filesOf(folder: string): Record<string, string> {
	const entries = readdirSync(folder, { recursive: true, withFileTypes: true })
	return Object.fromEntries(
		entries
			.filter((entry) => entry.isFile())
			.map(function textOf(entry) {
				const path = join(entry.parentPath, entry.name)
				return [relative(folder, path), readFileSync(path, 'utf8')]
			}),
	)
}

/** The answer of the copy of the package at `root` as `base` holds it into a folder holding `holding`, and the folder's files. */
async function copyOf(params: {
	root: string
	base: string
	holding?: Record<string, string>
}): Promise<{ answer: string | undefined; files: Record<string, string> }> {
	const folder = temporaryFolder('dialecte-base-copy-')
	writeFiles({ root: folder, files: params.holding ?? {} })
	const answer = await copyBaseTree({ root: params.root, base: params.base, folder })
	return { answer, files: filesOf(folder) }
}

describe(
	'copyBaseTree: the package as the base holds it',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it('a package below the top of its repository → its files at the base, no file of another folder', async () => {
			const repository = createScratchRepository({
				'.gitattributes': `${PACKAGE_PATH}/left-out.txt export-ignore\n`,
				[`${PACKAGE_PATH}/left-out.txt`]: 'not exported\n',
				[`${PACKAGE_PATH}/package.json`]: '{ "name": "demo" }\n',
				[`${PACKAGE_PATH}/src/a.ts`]: 'export const base = 1\n',
				'packages/other/b.ts': 'export const other = 1\n',
			})
			const base = headOf(repository)
			commitFiles({
				root: repository,
				files: { [`${PACKAGE_PATH}/src/a.ts`]: 'export const head = 1\n' },
				message: 'chore: the head',
			})

			await expect(copyOf({ root: join(repository, PACKAGE_PATH), base })).resolves.toEqual({
				answer: undefined,
				files: {
					'package.json': '{ "name": "demo" }\n',
					'src/a.ts': 'export const base = 1\n',
				},
			})
		})

		it('a file marked export-subst, the package at the top → its placeholder kept', async () => {
			const root = createScratchRepository({
				'.gitattributes': 'version.txt export-subst\n',
				'version.txt': '$Format:%H$\n',
			})

			await expect(copyOf({ root, base: headOf(root) })).resolves.toMatchObject({
				answer: undefined,
				files: { 'version.txt': '$Format:%H$\n' },
			})
		})

		it('a package the base does not hold → refused by name, nothing copied', async () => {
			const repository = createScratchRepository()
			const base = headOf(repository)
			commitFiles({
				root: repository,
				files: { [`${PACKAGE_PATH}/src/a.ts`]: 'export {}\n' },
				message: 'feat: the package',
			})

			await expect(
				copyOf({ root: join(repository, PACKAGE_PATH), base, holding: MARKER }),
			).resolves.toEqual({
				answer: `the base ${base} holds no file of ${PACKAGE_PATH}`,
				files: MARKER,
			})
		})

		it('a commit git cannot read → refused in git’s words, not as a package the base lacks', async () => {
			const root = createScratchRepository()

			await expect(copyOf({ root, base: 'a'.repeat(40) })).resolves.toEqual({
				answer: expect.stringMatching(/^git archive failed: /),
				files: {},
			})
		})
	},
)
