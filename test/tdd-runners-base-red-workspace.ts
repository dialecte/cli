/**
 * Real lots for the tests of the base as round 0: a lot whose repository's base commit holds a package of the
 * runner asked and `committed`, its worktree holding the lot's change (`written`); the `revised` cases or files
 * are declared through the verbs, as a lot does it (a test-writer station started, then `lot revised` in the
 * worktree), so the lot store holds their evidence. The caller restores the environment
 * (`vi.unstubAllEnvs`): the workspace stubs `XDG_STATE_HOME` and git's config into the test's folder.
 */
import { lstatSync, mkdirSync, readdirSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'

import { readIdentity } from '../src/lib/store/identity.ts'
import { LOT_LINK_SEGMENTS } from '../src/lib/store/store.constants.ts'
import { lotCommand } from './lot-command.ts'
import { createStartWorkspace, entriesOf } from './lot-start-workspace.ts'
import { git, writeFiles } from './scratch-repository.ts'
import { VITEST_FOLDER } from './scratch-vitest-package.constants.ts'
import {
	BASE_RED_LOT_START,
	BASE_RED_REVISED_AT,
	BASE_RED_STATION_START,
	FOLDER_LOGGING_INTERPRETER_TEMPLATE,
	LOGGING_VITEST_TEST_TEMPLATE,
	REVISION_REASON,
} from './tdd-runners-base-red-workspace.constants.ts'
import { NODE_PACKAGE_FILES } from './tdd-runners-node-workspace.constants.ts'
import { PYTHON_PACKAGE_FILES } from './tdd-runners-python-workspace.constants.ts'
import { requirePytest } from './tdd-runners-python-workspace.ts'

import type { BaseRedPackageParts, BaseRedRunner } from './tdd-runners-base-red-workspace.types.ts'

/** The worktree of a real lot: the base commit holding the runner's package and `committed`, then `written`, then `revised` declared through the verbs. */
export async function createBaseRedPackage(parts: BaseRedPackageParts): Promise<string> {
	const { worktree, lot } = await startRunnerLot(parts)
	writeFiles({ root: worktree, files: parts.written ?? {} })
	const revised = parts.revised ?? []
	if (revised.length > 0) {
		await lotVerb({
			cwd: worktree,
			argv: ['station', lot, 'start', 'test-writer', '--step', '1'],
			now: BASE_RED_STATION_START,
		})
		for (const entry of revised)
			await lotVerb({
				cwd: worktree,
				argv: ['revised', entry, REVISION_REASON],
				now: BASE_RED_REVISED_AT,
			})
	}
	return worktree
}

/** The files of the runner's package, as its scratch package commits them. */
function runnerFilesOf(runner: BaseRedRunner): Record<string, string> {
	if (runner === 'vitest')
		return {
			'package.json': `${JSON.stringify({ name: 'demo', type: 'module', devDependencies: { vitest: '^4.1.8' } }, null, '\t')}\n`,
			'.gitignore': 'node_modules\n',
		}
	if (runner === 'node') return NODE_PACKAGE_FILES
	requirePytest()
	return PYTHON_PACKAGE_FILES
}

/** A workspace whose repository commits the runner's package and `committed` on `main`, and the lot `lot start` makes there. */
async function startRunnerLot(
	parts: BaseRedPackageParts,
): Promise<{ worktree: string; lot: string }> {
	const start = createStartWorkspace()
	writeFiles({
		root: start.repository,
		files: { ...runnerFilesOf(parts.runner), ...parts.committed },
	})
	git({ root: start.repository, args: ['add', '-A'] })
	git({
		root: start.repository,
		args: ['commit', '-q', '--no-verify', '-m', 'chore: the base of the lot'],
	})
	const argv = ['start', start.workspace.briefPath]
	const output = await lotVerb({ cwd: start.cwd, argv, now: BASE_RED_LOT_START })
	const [lot] = entriesOf(start.store)
	const worktree =
		lot === undefined
			? undefined
			: (readIdentity({ lotFolder: join(start.store, lot) })?.worktree ?? undefined)
	// never a made-up folder: a relative one lands in the cwd's own repository and writes its tdd ledger
	if (lot === undefined || worktree === undefined)
		throw new Error(`lot ${argv.join(' ')} made no lot worktree: ${output}`)
	if (parts.runner === 'vitest') linkVitest(worktree)
	return { worktree, lot }
}

/** A lot verb that must succeed: throws with its output otherwise, so a fixture never stands half made; its output. */
async function lotVerb(params: { cwd: string; argv: string[]; now: Date }): Promise<string> {
	const result = await lotCommand(params)
	if (result.exitCode !== 0)
		throw new Error(`lot ${params.argv.join(' ')} failed (${result.exitCode}): ${result.output}`)
	return result.output
}

/** Links the cli's own vitest into a worktree, so that `npx --no-install vitest` runs there offline. */
function linkVitest(worktree: string): void {
	mkdirSync(join(worktree, 'node_modules', '.bin'), { recursive: true })
	symlinkSync(VITEST_FOLDER, join(worktree, 'node_modules', 'vitest'))
	symlinkSync(join('..', 'vitest', 'vitest.mjs'), join(worktree, 'node_modules', '.bin', 'vitest'))
}

/**
 * The vitest file that appends to `log` each time it is loaded, whichever tree loads it, and holds one case
 * `add > one` expecting `expected` from `add(1, 2)`.
 */
export function loggingVitestTestText(params: { log: string; expected: number }): string {
	return LOGGING_VITEST_TEST_TEMPLATE.replace('{log}', () => params.log).replace('{expected}', () =>
		String(params.expected),
	)
}

/** An interpreter script that appends the folder it runs from to `log` each time it runs, then runs python3. */
export function folderLoggingInterpreter(params: { log: string }): string {
	return FOLDER_LOGGING_INTERPRETER_TEMPLATE.replace('{log}', () => params.log)
}

/**
 * Everything a run could leave in or take from the package's tree: git's porcelain status, and every entry
 * of the tree (folders included, `.git` left out) with its modification time. What lies behind a lot worktree's
 * link to its lot store (`.dialecte/lot`) is the lot's record, which every tdd run of a lot appends its step
 * events to, not the tree: the link itself is kept, what it leads to left out. So a write a run makes through that link
 * (into the lot store) is not seen here: the cases that need the store's state read it themselves.
 */
export function snapshotTree(root: string): { status: string; entries: Record<string, number> } {
	const entries: Record<string, number> = {}
	const lotLink = LOT_LINK_SEGMENTS.join('/')
	for (const path of readdirSync(root, { recursive: true, encoding: 'utf8' }))
		if (path !== '.git' && !path.startsWith('.git/') && !path.startsWith(`${lotLink}/`))
			entries[path] = lstatSync(join(root, path)).mtimeMs
	return { status: git({ root, args: ['--no-optional-locks', 'status', '--porcelain'] }), entries }
}
