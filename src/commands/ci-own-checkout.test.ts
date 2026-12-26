/** `dialecte ci sync | check` in a linked worktree of the cli: the worktree's template, the running cli's code. */
import { spawnSync } from 'node:child_process'
import { appendFileSync, cpSync, existsSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
	CLI_SHAPED_PACKAGE_JSON,
	OWN_TEST_PATH,
	OWN_TEST_WORKFLOW,
} from '../../test/ci-package.constants.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import {
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { CI_TEMPLATE_FOLDER } from '../lib/ci/ci-template.constants.ts'
import { planCiSync } from '../lib/ci/ci-template.ts'
import { CI_LINES } from './ci.constants.ts'
import { runCi } from './ci.ts'

import { describe, expect, it } from 'vitest'

import type { CommandResult } from '../lib/command-result.types.ts'

const OWN_ROOT = fileURLToPath(new URL('../..', import.meta.url))
const COPY = '.github/workflows/_publish.yml'
const TEMPLATE = `templates/ci/${COPY}`
const RELEASE_COPY = '.github/workflows/_tag-release.yml'
const RELEASE_TEMPLATE = `templates/ci/${RELEASE_COPY}`
const EDIT = '# edited by the change\n'
const NEW_SLOT = '__dialecte_new__'
const ADDED_COPY = '.github/workflows/_added.yml'
const LATER_COPY = '.github/workflows/later.yml'
/** A path only the running cli's template has, when no merge base says whether the change deleted it. */
const UNDECIDED_LINE =
	'ci: {path} is left as it is: no merge base with main says whether this change deleted its template'

/** A repository shaped like the cli's: its package, its test workflow, its template and the copies in step. */
function cliRepository(): string {
	const root = createScratchRepository({
		'package.json': JSON.stringify({ ...JSON.parse(CLI_SHAPED_PACKAGE_JSON), type: 'module' }),
		[OWN_TEST_PATH]: OWN_TEST_WORKFLOW,
	})
	cpSync(join(OWN_ROOT, 'templates/ci'), join(root, 'templates/ci'), { recursive: true })
	runCi({ cwd: root, argv: ['sync'] })
	git({ root, args: ['add', '-A'] })
	git({ root, args: ['commit', '-q', '-m', 'chore: template and copies'] })
	return root
}

function linkedWorktreeOf(main: string): string {
	const path = join(temporaryFolder('dialecte-ci-own-'), 'lot')
	git({ root: main, args: ['worktree', 'add', '-q', '-b', 'lot', path] })
	return path
}

function checkouts(): { main: string; worktree: string } {
	const main = cliRepository()
	return { main, worktree: linkedWorktreeOf(main) }
}

/** A linked worktree branched while both held a workflow of the repository's own. */
function checkoutsWithAnOwnFile(): { main: string; worktree: string } {
	const main = cliRepository()
	writeFiles({ root: main, files: { [ADDED_COPY]: 'name: own\n' } })
	git({ root: main, args: ['add', '-A'] })
	git({ root: main, args: ['commit', '-q', '-m', 'chore: an own workflow'] })
	return { main, worktree: linkedWorktreeOf(main) }
}

function mainMakesItATemplate(main: string): void {
	writeFiles({ root: main, files: { [`${CI_TEMPLATE_FOLDER}/${ADDED_COPY}`]: 'name: own\n' } })
	git({ root: main, args: ['add', '-A'] })
	git({ root: main, args: ['commit', '-q', '-m', 'chore: make it a template'] })
}

/** A file's text, undefined when it is gone. */
function textAt(path: string): string | undefined {
	return existsSync(path) ? readFileSync(path, 'utf8') : undefined
}

/** Main commits a template the lot's branch point did not hold. */
function mainAddsATemplate(params: { main: string; path: string }): void {
	const template = `${CI_TEMPLATE_FOLDER}/${params.path}`
	writeFiles({ root: params.main, files: { [template]: 'name: added\n' } })
	git({ root: params.main, args: ['add', '-A'] })
	git({ root: params.main, args: ['commit', '-q', '-m', 'chore: add a template'] })
}

function editFiles(params: { root: string; paths: readonly string[]; text: string }): void {
	for (const path of params.paths) appendFileSync(join(params.root, path), params.text)
}

function ciIn(params: {
	cwd: string
	verb: 'sync' | 'check'
	runningPackage: string
}): CommandResult {
	const call = { cwd: params.cwd, argv: [params.verb], runningPackage: params.runningPackage }
	return runCi(call)
}

function linesOf(result: CommandResult): string[] {
	return result.output.split('\n')
}

/** The command's own lines, the diff lines of an update left out. */
function ciLinesOf(result: CommandResult): string[] {
	return linesOf(result).filter((line) => line.startsWith('ci: '))
}

const OWN_LINE = CI_LINES.own.replace('{paths}', OWN_TEST_PATH)
const IN_STEP = [CI_LINES.inStep, OWN_LINE]

/** The bin of the running cli, its sources copied into `main`: `node <main>/src/cli.ts ci <verb>`. */
function binIn(params: { main: string; cwd: string; verb: 'sync' | 'check' }) {
	return spawnSync(process.execPath, [join(params.main, 'src/cli.ts'), 'ci', params.verb], {
		cwd: params.cwd,
		encoding: 'utf8',
	})
}

function installSources(main: string): void {
	cpSync(join(OWN_ROOT, 'src'), join(main, 'src'), {
		recursive: true,
		filter: (source) => !source.endsWith('.test.ts'),
	})
	symlinkSync(join(OWN_ROOT, 'node_modules'), join(main, 'node_modules'), 'junction')
}

describe(
	'runCi in a linked worktree of the running cli',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('a template and its copy edited → check in step, exit 0', () => {
			const { main, worktree } = checkouts()
			editFiles({ root: worktree, paths: [TEMPLATE, COPY], text: EDIT })

			const result = ciIn({ cwd: worktree, verb: 'check', runningPackage: main })

			expect({ exitCode: result.exitCode, lines: ciLinesOf(result) }).toEqual({
				exitCode: 0,
				lines: IN_STEP,
			})
		})

		it('the template edited, not the copy → check exit 1 naming the file', () => {
			const { main, worktree } = checkouts()
			editFiles({ root: worktree, paths: [TEMPLATE], text: EDIT })

			const result = ciIn({ cwd: worktree, verb: 'check', runningPackage: main })

			expect({ exitCode: result.exitCode, lines: ciLinesOf(result) }).toEqual({
				exitCode: 1,
				lines: [CI_LINES.differs.replace('{path}', COPY), CI_LINES.fix, OWN_LINE],
			})
		})

		it("the template edited, then sync → the copy holds the worktree's text, check in step", () => {
			const { main, worktree } = checkouts()
			editFiles({ root: worktree, paths: [TEMPLATE], text: EDIT })

			const sync = ciIn({ cwd: worktree, verb: 'sync', runningPackage: main })
			const check = ciIn({ cwd: worktree, verb: 'check', runningPackage: main })

			expect({
				sync: { exitCode: sync.exitCode, lines: ciLinesOf(sync) },
				edited: readFileSync(join(worktree, COPY), 'utf8').endsWith(EDIT),
				check: { exitCode: check.exitCode, lines: ciLinesOf(check) },
			}).toEqual({
				sync: { exitCode: 0, lines: [CI_LINES.updated.replace('{path}', COPY), OWN_LINE] },
				edited: true,
				check: { exitCode: 0, lines: IN_STEP },
			})
		})

		it("another repository naming itself the cli → judged by the running cli's template, exit 1", () => {
			const main = cliRepository()
			const other = cliRepository()
			editFiles({ root: other, paths: [TEMPLATE, COPY], text: EDIT })

			const result = ciIn({ cwd: other, verb: 'check', runningPackage: main })

			expect({ exitCode: result.exitCode, first: linesOf(result)[0] }).toEqual({
				exitCode: 1,
				first: CI_LINES.differs.replace('{path}', COPY),
			})
		})

		it('a new slot in the template → sync and check exit 1 from the bin, naming it and the route; nothing written', () => {
			const { main, worktree } = checkouts()
			installSources(main)
			editFiles({ root: worktree, paths: [TEMPLATE], text: `# ${NEW_SLOT}\n` })
			const before = git({ root: worktree, args: ['status', '--porcelain'] })

			const runs = (['sync', 'check'] as const).map((verb) => binIn({ main, cwd: worktree, verb }))

			expect({
				refusals: runs.map((run) => ({
					exitCode: run.status,
					slot: run.stderr.includes(NEW_SLOT),
					route: run.stderr.includes('two changes'),
				})),
				status: git({ root: worktree, args: ['status', '--porcelain'] }),
			}).toEqual({
				refusals: [
					{ exitCode: 1, slot: true, route: true },
					{ exitCode: 1, slot: true, route: true },
				],
				status: before,
			})
		})

		it('a template deleted, its copy kept → check says it should be deleted; sync deletes it, check in step', () => {
			const { main, worktree } = checkouts()
			rmSync(join(worktree, RELEASE_TEMPLATE))

			const drifted = ciIn({ cwd: worktree, verb: 'check', runningPackage: main })
			const sync = ciIn({ cwd: worktree, verb: 'sync', runningPackage: main })
			const synced = ciIn({ cwd: worktree, verb: 'check', runningPackage: main })

			expect({
				drifted: { exitCode: drifted.exitCode, lines: ciLinesOf(drifted) },
				sync: { exitCode: sync.exitCode, lines: ciLinesOf(sync) },
				copyLeft: existsSync(join(worktree, RELEASE_COPY)),
				synced: { exitCode: synced.exitCode, lines: ciLinesOf(synced) },
			}).toEqual({
				drifted: {
					exitCode: 1,
					lines: [CI_LINES.extra.replace('{path}', RELEASE_COPY), CI_LINES.fix, OWN_LINE],
				},
				sync: { exitCode: 0, lines: [CI_LINES.deleted.replace('{path}', RELEASE_COPY), OWN_LINE] },
				copyLeft: false,
				synced: { exitCode: 0, lines: IN_STEP },
			})
		})

		it('a template deletion committed, a later template over an own file → only the copy goes', () => {
			const { main, worktree } = checkouts()
			git({ root: worktree, args: ['rm', '-q', RELEASE_TEMPLATE] })
			git({ root: worktree, args: ['commit', '-q', '-m', 'chore: drop a template'] })
			mainAddsATemplate({ main, path: ADDED_COPY })
			writeFiles({ root: worktree, files: { [ADDED_COPY]: 'name: own\n' } })

			const sync = ciIn({ cwd: worktree, verb: 'sync', runningPackage: main })

			const own = CI_LINES.own.replace('{paths}', `${ADDED_COPY}, ${OWN_TEST_PATH}`)
			expect({
				lines: ciLinesOf(sync),
				left: existsSync(join(worktree, RELEASE_COPY)),
				kept: textAt(join(worktree, ADDED_COPY)),
			}).toEqual({
				lines: [CI_LINES.deleted.replace('{path}', RELEASE_COPY), own],
				left: false,
				kept: 'name: own\n',
			})
		})

		it('a template main adds after the branch, own file at its path → in step, sync keeps it', () => {
			const { main, worktree } = checkouts()
			writeFiles({ root: main, files: { [`templates/ci/${ADDED_COPY}`]: 'name: added\n' } })
			git({ root: main, args: ['add', '-A'] })
			git({ root: main, args: ['commit', '-q', '-m', 'chore: add a template'] })
			writeFiles({ root: worktree, files: { [ADDED_COPY]: 'name: own\n' } })

			const check = ciIn({ cwd: worktree, verb: 'check', runningPackage: main })
			const sync = ciIn({ cwd: worktree, verb: 'sync', runningPackage: main })

			const own = CI_LINES.own.replace('{paths}', `${ADDED_COPY}, ${OWN_TEST_PATH}`)
			expect({
				check: { exitCode: check.exitCode, lines: ciLinesOf(check) },
				sync: { exitCode: sync.exitCode, lines: ciLinesOf(sync) },
				kept: textAt(join(worktree, ADDED_COPY)),
			}).toEqual({
				check: { exitCode: 0, lines: [CI_LINES.inStep, own] },
				sync: { exitCode: 0, lines: [CI_LINES.inStep, own] },
				kept: 'name: own\n',
			})
		})

		it('a worktree without templates/ci → refused, naming the folder', () => {
			const { main, worktree } = checkouts()
			rmSync(join(worktree, CI_TEMPLATE_FOLDER), { recursive: true })

			function check(): CommandResult {
				return ciIn({ cwd: worktree, verb: 'check', runningPackage: main })
			}

			expect(check).toThrow(`no ${CI_TEMPLATE_FOLDER} folder`)
		})

		it('an older main merging, its template dropped → a later one leaves the own file', () => {
			const { main, worktree } = checkoutsWithAnOwnFile()
			mainMakesItATemplate(main)
			const merged = git({ root: main, args: ['rev-parse', 'HEAD'] }).trim()
			mainAddsATemplate({ main, path: LATER_COPY })
			git({ root: worktree, args: ['merge', '-q', '--no-ff', '--no-commit', merged] })
			git({ root: worktree, args: ['rm', '-q', '-f', `${CI_TEMPLATE_FOLDER}/${ADDED_COPY}`] })
			writeFiles({ root: worktree, files: { [LATER_COPY]: 'name: later\n' } })

			const check = ciIn({ cwd: worktree, verb: 'check', runningPackage: main })

			const own = CI_LINES.own.replace('{paths}', `${OWN_TEST_PATH}, ${LATER_COPY}`)
			expect({ exitCode: check.exitCode, lines: ciLinesOf(check) }).toEqual({
				exitCode: 1,
				lines: [CI_LINES.extra.replace('{path}', ADDED_COPY), CI_LINES.fix, own],
			})
		})

		it('no merge base with main → check red on its template, sync deletes nothing', () => {
			const { main, worktree } = checkoutsWithAnOwnFile()
			git({ root: worktree, args: ['checkout', '-q', '--orphan', 'unrelated'] })
			git({ root: worktree, args: ['commit', '-q', '-m', 'chore: unrelated history'] })
			mainMakesItATemplate(main)
			const before = git({ root: worktree, args: ['status', '--porcelain'] })

			const check = ciIn({ cwd: worktree, verb: 'check', runningPackage: main })
			const sync = ciIn({ cwd: worktree, verb: 'sync', runningPackage: main })

			const undecided = UNDECIDED_LINE.replace('{path}', ADDED_COPY)
			expect({
				check: { exitCode: check.exitCode, lines: ciLinesOf(check) },
				sync: { exitCode: sync.exitCode, lines: ciLinesOf(sync) },
				status: git({ root: worktree, args: ['status', '--porcelain'] }),
			}).toEqual({
				check: { exitCode: 1, lines: [undecided, OWN_LINE] },
				sync: { exitCode: 1, lines: [undecided, OWN_LINE] },
				status: before,
			})
		})
	},
)

describe('planCiSync', () => {
	it('a managed path that is the same file as a wanted one → not deleted', () => {
		const root = temporaryFolder('dialecte-ci-same-')
		writeFiles({ root, files: { 'a.yml': 'a\n' } })
		symlinkSync('a.yml', join(root, 'b.yml'))

		const plan = planCiSync({ root, wanted: new Map([['a.yml', 'a\n']]), managed: ['b.yml'] })

		expect(plan.changes).toEqual([])
	})
})
