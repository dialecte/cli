/**
 * A scratch cli repository with two linked worktrees, an installed copy of the cli, another repository and a folder
 * outside any repository: the places a lot's cli may be started from and act in.
 */
import { realpathSync } from 'node:fs'
import { join } from 'node:path'

import { CLI_PACKAGE } from '../src/lib/skills/cli-invocations.constants.ts'
import { OWN_VERSION } from './cli-floor-workspace.constants.ts'
import { bareFolder, cliManifestAt } from './cli-floor-workspace.ts'
import { createScratchRepository, git, temporaryFolder, writeFiles } from './scratch-repository.ts'

/**
 * A repository on `main` whose package.json names the cli at `version` (the running cli's own by default: no floor
 * refusal), holding `src/cli.ts`, `dist/cli.js`, a one-step `dialecte.gate` and a sub-folder; worktrees A and B linked
 * to it; the cli installed in worktree A's `node_modules` (no `.git` of its own); another repository; a folder outside
 * any repository. Every path is a real path.
 */
export function createSelfJudgeWorkspace(params: { version?: string } = {}): {
	/** The main checkout. */
	main: string
	/** The two linked worktrees. */
	worktreeA: string
	worktreeB: string
	/** Worktree A's sub-folder. */
	subFolderA: string
	/** The entry of the installed copy, inside worktree A. */
	installedEntry: string
	/** A repository of another package. */
	unrelated: string
	/** A folder outside any repository. */
	outside: string
} {
	const version = params.version ?? OWN_VERSION
	const manifest = {
		...(JSON.parse(cliManifestAt({ version })) as Record<string, unknown>),
		dialecte: { gate: { fast: [{ name: 'check', run: 'true' }] } },
	}
	const main = realpathSync(
		createScratchRepository({
			'package.json': `${JSON.stringify(manifest, null, 2)}\n`,
			'src/cli.ts': 'export {}\n',
			'dist/cli.js': 'export {}\n',
			'sub/README.md': 'a sub-folder\n',
		}),
	)
	const worktrees = realpathSync(temporaryFolder('dialecte-self-judge-worktrees-'))
	const worktreeA = join(worktrees, 'a')
	const worktreeB = join(worktrees, 'b')
	git({ root: main, args: ['worktree', 'add', '-q', '-b', 'lot-a', worktreeA] })
	git({ root: main, args: ['worktree', 'add', '-q', '-b', 'lot-b', worktreeB] })
	const installed = join('node_modules', ...CLI_PACKAGE.split('/'))
	writeFiles({
		root: worktreeA,
		files: {
			[join(installed, 'package.json')]: cliManifestAt({ version }),
			[join(installed, 'dist', 'cli.js')]: 'export {}\n',
		},
	})
	return {
		main,
		worktreeA,
		worktreeB,
		subFolderA: join(worktreeA, 'sub'),
		installedEntry: join(worktreeA, installed, 'dist', 'cli.js'),
		unrelated: realpathSync(createScratchRepository()),
		outside: realpathSync(bareFolder()),
	}
}
