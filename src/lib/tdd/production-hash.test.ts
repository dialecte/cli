/** The production hash is one function of the production files on disk, never of the index. */
import { renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'
import { join, sep } from 'node:path'

import { counted } from '../../../test/counting-fs.ts'
import {
	cloneRepository,
	createScratchRepository,
	git,
	initializeRepository,
	isolateGitConfig,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { SYNC_SKILLS_FOLDER, SYNCED_SKILL } from '../../../test/sync-outputs-workspace.constants.ts'
import { writeManifest } from '../../../test/sync-outputs-workspace.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { declarationOfManifest } from './package-declaration.ts'
import { hashProduction, isProductionPath, readSyncOutputs } from './tdd-files.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

const spawned = vi.hoisted(() => ({ armed: false, count: 0 }))

vi.mock('node:fs', async (importOriginal) => {
	const { countingFs } = await import('../../../test/counting-fs.ts')
	const actual = await importOriginal<typeof import('node:fs')>()
	return countingFs(actual)
})

vi.mock('node:child_process', async (importOriginal) => {
	const actual = await importOriginal<typeof import('node:child_process')>()
	return {
		...actual,
		spawnSync: function countingSpawn(...args: unknown[]): unknown {
			if (spawned.armed) spawned.count += 1
			return Reflect.apply(actual.spawnSync, undefined, args)
		},
	}
})

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const PACKAGE_JSON = { name: 'demo' }

const PACKAGE_FILES = {
	'package.json': `${JSON.stringify(PACKAGE_JSON)}\n`,
	'src/a.ts': 'export const A = 1\n',
	'src/b.ts': 'export const B = 1\n',
	'src/a.test.ts': "import { it } from 'vitest'\nit('a', () => {})\n",
}

function stageAll(root: string): void {
	git({ root, args: ['add', '-A'] })
}

function commitAll(root: string): void {
	stageAll(root)
	git({ root, args: ['commit', '-q', '-m', 'chore: base'] })
}

/** The production hash of the package at `root` as the engine reads it now; a refusal as its text. */
function hashOfPackage(root: string): string {
	const result = hashProduction({
		root,
		declaration: declarationOfManifest(PACKAGE_JSON),
		syncOutputs: readSyncOutputs(root),
	})
	return typeof result === 'string' ? result : `refusal: ${result.refusal}`
}

function isProductionIn(root: string) {
	const syncOutputs = readSyncOutputs(root)
	return function isProduction(file: string): boolean {
		return isProductionPath({
			root,
			file,
			declaration: declarationOfManifest(PACKAGE_JSON),
			syncOutputs,
		})
	}
}

/** A partial commit's temporary index: HEAD's tree with `src/a.ts` on top, in a folder outside the repository. */
function useTemporaryIndex(root: string): void {
	vi.stubEnv('GIT_INDEX_FILE', join(temporaryFolder('dialecte-index-'), 'index'))
	git({ root, args: ['read-tree', 'HEAD'] })
	git({ root, args: ['update-index', '--add', 'src/a.ts'] })
}

type HashRow = {
	title: string
	/** The files of the package, committed at its base. */
	files: Record<string, string>
	/** The folder of the package in its repository (`''` when it is the repository). */
	packageFolder: string
	/** Changes the repository `root`, reading the package's hash with `hashOf` when it chooses. */
	measure: (params: { root: string; hashOf: () => string }) => string[]
	/** The number of different hashes among those `measure` returns. */
	distinct: number
}

type Change = (root: string) => void

function unstagedThenStaged(change: Change): HashRow['measure'] {
	return ({ root, hashOf }) => {
		change(root)
		const unstaged = hashOf()
		stageAll(root)
		return [unstaged, hashOf()]
	}
}

function stateThen(params: { change: Change; after?: Change }): HashRow['measure'] {
	return ({ root, hashOf }) => {
		const state = hashOf()
		params.change(root)
		params.after?.(root)
		return [state, hashOf()]
	}
}

function removeB(root: string): void {
	rmSync(join(root, 'src/b.ts'))
}
function writeB(text: string): Change {
	return (root) => writeFiles({ root, files: { 'src/b.ts': text } })
}

function row(params: Omit<HashRow, 'files' | 'packageFolder'>): HashRow {
	return { files: PACKAGE_FILES, packageFolder: '', ...params }
}

const ROWS: HashRow[] = [
	row({
		title: 'a deletion: unstaged, then staged → the same hash',
		measure: unstagedThenStaged(removeB),
		distinct: 1,
	}),
	row({
		title: 'a rename: unstaged, then staged → the same hash',
		measure: unstagedThenStaged((root) =>
			renameSync(join(root, 'src/b.ts'), join(root, 'src/c.ts')),
		),
		distinct: 1,
	}),
	row({
		title: 'a deletion made with git rm: before and after git add -A → the same hash',
		measure: unstagedThenStaged((root) => git({ root, args: ['rm', '-q', 'src/b.ts'] })),
		distinct: 1,
	}),
	row({
		title: 'a new file: unstaged, then staged → the same hash',
		measure: unstagedThenStaged((root) =>
			writeFiles({ root, files: { 'src/n.ts': 'export const N = 1\n' } }),
		),
		distinct: 1,
	}),
	row({
		title: 'an edited file: unstaged, then staged → the same hash',
		measure: unstagedThenStaged((root) =>
			writeFiles({ root, files: { 'src/a.ts': 'export const A = 2\n' } }),
		),
		distinct: 1,
	}),
	row({
		title:
			"a deletion read through a partial commit's temporary index, which still holds the file → the same hash: the files on disk",
		measure: ({ root, hashOf }) => {
			git({ root, args: ['rm', '-q', 'src/b.ts'] })
			const own = hashOf()
			useTemporaryIndex(root)
			return [own, hashOf()]
		},
		distinct: 1,
	}),
	row({
		title: 'a deletion read through a relative GIT_INDEX_FILE → the same hash',
		measure: ({ root, hashOf }) => {
			removeB(root)
			const plain = hashOf()
			vi.stubEnv('GIT_INDEX_FILE', '.git/index')
			return [plain, hashOf()]
		},
		distinct: 1,
	}),
	row({
		title:
			'an untracked sync output of a listed skill, then staged → not production: the hash before it was written, all three',
		measure: ({ root, hashOf }) => {
			writeManifest({ root, folder: SYNC_SKILLS_FOLDER, installed: [SYNCED_SKILL] })
			commitAll(root)
			const before = hashOf()
			writeFiles({
				root,
				files: { [`${SYNC_SKILLS_FOLDER}/${SYNCED_SKILL}/SKILL.md`]: '# synced\n' },
			})
			const untracked = hashOf()
			stageAll(root)
			return [before, untracked, hashOf()]
		},
		distinct: 1,
	}),
	row({
		title: 'a file staged, then removed from the disk → the hash it had before it existed',
		measure: stateThen({
			change: (root) => {
				writeFiles({ root, files: { 'src/n.ts': 'export const N = 1\n' } })
				git({ root, args: ['add', 'src/n.ts'] })
			},
			after: (root) => rmSync(join(root, 'src/n.ts')),
		}),
		distinct: 1,
	}),
	{
		title:
			'a package in a subfolder of its repository, a deletion: unstaged, then staged → the same hash',
		files: Object.fromEntries(
			Object.entries(PACKAGE_FILES).map(([file, text]) => [`pkg/${file}`, text]),
		),
		packageFolder: 'pkg',
		measure: unstagedThenStaged((root) => rmSync(join(root, 'pkg/src/b.ts'))),
		distinct: 1,
	},
	row({
		title: 'a file deleted after the state, unstaged → another hash',
		measure: stateThen({ change: removeB }),
		distinct: 2,
	}),
	row({
		title: 'a file deleted after the state, the deletion staged → another hash',
		measure: stateThen({ change: removeB, after: stageAll }),
		distinct: 2,
	}),
	row({
		title: 'other bytes: a file deleted, staged, re-created → another hash',
		measure: stateThen({
			change: (root) => {
				removeB(root)
				stageAll(root)
			},
			after: writeB('export const B = 2\n'),
		}),
		distinct: 2,
	}),
	row({
		title: 'same bytes (control): a file deleted, staged, re-created → the hash of the state',
		measure: stateThen({
			change: (root) => {
				removeB(root)
				stageAll(root)
			},
			after: writeB(PACKAGE_FILES['src/b.ts']),
		}),
		distinct: 1,
	}),
	row({
		title: 'a link replaced by a file holding the link text → another hash: the mode is part of it',
		measure: ({ root, hashOf }) => {
			symlinkSync('target', join(root, 'src/l'))
			commitAll(root)
			const linked = hashOf()
			unlinkSync(join(root, 'src/l'))
			writeFileSync(join(root, 'src/l'), 'target')
			return [linked, hashOf()]
		},
		distinct: 2,
	}),
	row({
		title: 'a CRLF-only rewrite under core.autocrlf=true → the hash of the state: the same blob',
		measure: ({ root, hashOf }) => {
			vi.stubEnv('GIT_CONFIG_COUNT', '1')
			vi.stubEnv('GIT_CONFIG_KEY_0', 'core.autocrlf')
			vi.stubEnv('GIT_CONFIG_VALUE_0', 'true')
			const state = hashOf()
			writeFileSync(join(root, 'src/a.ts'), 'export const A = 1\r\n')
			return [state, hashOf()]
		},
		distinct: 1,
	}),
]

describe(
	'hashProduction: a function of the production files on disk',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each(ROWS)('$title', ({ files, packageFolder, measure, distinct }) => {
			isolateGitConfig()
			const root = createScratchRepository(files)

			const hashes = measure({ root, hashOf: () => hashOfPackage(join(root, packageFolder)) })

			expect({
				allHashes: hashes.every((hash) => /^[0-9a-f]{64}$/.test(hash)),
				distinct: new Set(hashes).size,
			}).toEqual({ allHashes: true, distinct })
		})
	},
)

describe(
	'hashProductionTree and hashProduction: trees, gitlinks, reads',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it('a commit of the history → the hash of a checkout of that commit', async () => {
			isolateGitConfig()
			const root = createScratchRepository(PACKAGE_FILES)
			const commit = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
			writeFiles({ root, files: { 'src/a.ts': 'export const A = 2\n' } })
			commitAll(root)
			const clone = cloneRepository({
				origin: root,
				into: join(temporaryFolder('dialecte-clone-'), 'clone'),
			})
			git({ root: clone, args: ['checkout', '-q', commit] })

			// loaded here: the file's other cases pass at the lot base, where the module does not exist
			const { hashProductionTree } = await import('./production-hash.ts')
			const fromTree = hashProductionTree({
				root,
				tree: commit,
				isProduction: isProductionIn(root),
			})

			expect(fromTree).toBe(hashOfPackage(clone))
		})

		it('a tracked gitlink among the production paths → a refusal naming its path', () => {
			isolateGitConfig()
			const root = createScratchRepository(PACKAGE_FILES)
			const nested = initializeRepository({
				root: join(root, 'src/sub'),
				files: { 'index.ts': 'export {}\n' },
			})
			git({
				root,
				args: [
					'update-index',
					'--add',
					'--cacheinfo',
					`160000,${git({ root: nested, args: ['rev-parse', 'HEAD'] }).trim()},src/sub`,
				],
			})
			git({ root, args: ['commit', '-q', '-m', 'chore: gitlink'] })

			expect(
				hashProduction({
					root,
					declaration: declarationOfManifest(PACKAGE_JSON),
					syncOutputs: readSyncOutputs(root),
				}),
			).toEqual({
				refusal: expect.stringMatching(/^src\/sub is a folder git lists as one entry/),
			})
		})

		function countedRun(count: number) {
			const root = createScratchRepository({
				...PACKAGE_FILES,
				...Object.fromEntries(
					Array.from({ length: 20 }, (_unused, index) => [
						`src/p${index}.ts`,
						`export const P = ${index}\n`,
					]),
				),
			})
			const syncOutputs = readSyncOutputs(root)
			for (let index = 0; index < count; index += 1)
				writeFiles({
					root,
					files: {
						[`src/p${index}.ts`]: `export const P = ${index + 100}\n`,
						[`src/n${index}.ts`]: `export const N = ${index}\n`,
					},
				})
			counted.reads.length = 0
			spawned.count = 0
			counted.armed = true
			spawned.armed = true
			const hash = hashProduction({
				root,
				declaration: declarationOfManifest(PACKAGE_JSON),
				syncOutputs,
			})
			counted.armed = false
			spawned.armed = false
			return {
				hashed: typeof hash === 'string',
				productionReads: counted.reads.filter((path) => path.startsWith(`${root}${sep}src${sep}`))
					.length,
				spawns: spawned.count,
			}
		}

		it('one production file changed and untracked, or twenty → no production file read, the same git processes', () => {
			isolateGitConfig()
			const runs = [countedRun(1), countedRun(20)]

			expect(
				runs.map((run) => ({
					hashed: run.hashed,
					productionReads: run.productionReads,
					sameSpawns: run.spawns === runs[0]?.spawns,
				})),
			).toEqual([
				{ hashed: true, productionReads: 0, sameSpawns: true },
				{ hashed: true, productionReads: 0, sameSpawns: true },
			])
		})
	},
)
