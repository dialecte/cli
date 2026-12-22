/**
 * `gate --hook`'s tdd step reads the production files on disk, never the index: a deletion or a rename staged after
 * the green leaves the receipts proven, a file deleted or rewritten after it makes them stale, and a skills-sync
 * output only staged is not production.
 */
import { renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { runHookIn } from '../../test/gate-hook.ts'
import { hookPackage, redThenGreen } from '../../test/hook-tdd-package.ts'
import { countRuns } from '../../test/scratch-checks.ts'
import { git, isolateGitConfig, writeFiles } from '../../test/scratch-repository.ts'
import {
	SYNC_SKILLS_FOLDER,
	SYNCED_SKILL,
	SYNCED_SKILL_FILE,
} from '../../test/sync-outputs-workspace.constants.ts'
import { writeManifest } from '../../test/sync-outputs-workspace.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { HOOK_TDD_STALE_REASON } from '../lib/gate/hook-tdd.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A production file the package holds at its base, with the text it has there. */
const OLD_FILE = 'src/old.ts'
const OLD_TEXT = 'export const OLD = 1\n'

/** The first line of a hook that found the receipts of the one case proven. */
const PROVEN_LINE = 'ok    tdd  1 case(s) of the change: 1 red then green'

/** The first line of a hook that found one case stale. */
const STALE_LINE = `FAIL  tdd  ${fillMessage({ template: HOOK_TDD_STALE_REASON, values: { count: '1' } })}`

/** The state a package is brought to before the hook runs, and what the hook answers there. */
type HookRow = {
	title: string
	/** Makes the change of the row, at the point of the row's green, in the package `root`. */
	prepare: (root: string) => Promise<void>
	expected: { exitCode: number; first: string; declared: number }
}

/** The package with `OLD_FILE` committed at its base. */
function packageWithOldFile(): { root: string; counter: string } {
	const made = hookPackage({ declared: true })
	writeFiles({ root: made.root, files: { [OLD_FILE]: OLD_TEXT } })
	git({ root: made.root, args: ['add', '-A'] })
	git({ root: made.root, args: ['commit', '-q', '-m', 'chore: old file'] })
	return made
}

const ROWS: HookRow[] = [
	{
		title:
			'a deletion staged after the green → ok tdd: the file was deleted before it, the same state',
		prepare: async (root) => {
			rmSync(join(root, OLD_FILE))
			await redThenGreen(root)
		},
		expected: { exitCode: 0, first: PROVEN_LINE, declared: 1 },
	},
	{
		title:
			'a rename staged after the green → ok tdd: the file was renamed before it, the same state',
		prepare: async (root) => {
			renameSync(join(root, OLD_FILE), join(root, 'src/kept.ts'))
			await redThenGreen(root)
		},
		expected: { exitCode: 0, first: PROVEN_LINE, declared: 1 },
	},
	{
		title: 'a git rm before the green → ok tdd: the deletion was staged at the green already',
		prepare: async (root) => {
			git({ root, args: ['rm', '-q', OLD_FILE] })
			await redThenGreen(root)
		},
		expected: { exitCode: 0, first: PROVEN_LINE, declared: 1 },
	},
	{
		title: 'a deletion after the green, staged → FAIL tdd: the production is not the one proven',
		prepare: async (root) => {
			await redThenGreen(root)
			rmSync(join(root, OLD_FILE))
			git({ root, args: ['add', '-A'] })
		},
		expected: { exitCode: 1, first: STALE_LINE, declared: 0 },
	},
	{
		title:
			'a file re-created with other text after the green, staged → FAIL tdd: the production is not the one proven',
		prepare: async (root) => {
			rmSync(join(root, OLD_FILE))
			git({ root, args: ['add', '-A'] })
			await redThenGreen(root)
			writeFiles({ root, files: { [OLD_FILE]: 'export const OLD = 2\n' } })
			git({ root, args: ['add', '-A'] })
		},
		expected: { exitCode: 1, first: STALE_LINE, declared: 0 },
	},
	{
		title:
			"a file of a skill its folder's sync manifest lists that HEAD holds, edited and not staged (control) → FAIL tdd naming it",
		prepare: async (root) => {
			writeManifest({ root, folder: SYNC_SKILLS_FOLDER, installed: [SYNCED_SKILL] })
			writeFiles({ root, files: { [SYNCED_SKILL_FILE]: '# synced\n' } })
			git({ root, args: ['add', '-A'] })
			git({ root, args: ['commit', '-q', '-m', 'chore: synced skill'] })
			await redThenGreen(root)
			writeFileSync(join(root, SYNCED_SKILL_FILE), '# synced, edited\n')
		},
		expected: {
			exitCode: 1,
			first: `FAIL  tdd  the working files are not the commit: ${SYNCED_SKILL_FILE}`,
			declared: 0,
		},
	},
]

describe('gate --hook: the production the receipts prove is the files on disk', () => {
	it.each(ROWS)(
		'$title',
		async ({ prepare, expected }) => {
			isolateGitConfig()
			const { root, counter } = packageWithOldFile()
			await prepare(root)

			const result = await runHookIn({ cwd: root })

			expect({
				exitCode: result.exitCode,
				first: result.output.split('\n')[0],
				declared: countRuns(counter),
			}).toEqual(expected)
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)
})
