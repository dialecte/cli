/** A record write outside git: the record lock lives beside the record, so a lot.json writer needs no git. */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { lotCommand } from '../../../test/lot-command.ts'
import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { ownLotFolderOf } from '../design/design-gate.ts'
import { LOT_FILE } from '../worktree/worktree.constants.ts'
import { NO_GIT_WRITERS } from './lock-folder-no-git.constants.ts'
import { lockFolderOf } from './lock-folder.ts'

import { describe, expect, it } from 'vitest'

/** A package folder outside every repository holding `files`: its package.json marks the root, no git above it. */
function packageOutsideGit(params: { files: Record<string, string> }): string {
	const root = temporaryFolder('dialecte-no-git-')
	writeFiles({ root, files: { 'package.json': '{}\n', ...params.files } })
	return root
}

/** What the verb answered and the keys the lot file then declares; a throw is the answer it gave instead. */
async function lotWriteOf(params: { root: string; argv: string[] }) {
	try {
		const result = await lotCommand({ cwd: params.root, argv: params.argv })
		return {
			exitCode: result.exitCode,
			declared: Object.keys(JSON.parse(readFileSync(join(params.root, LOT_FILE), 'utf8'))),
		}
	} catch (error) {
		return { thrown: (error as Error).message }
	}
}

describe('record writes outside git', { timeout: HELPER_SCENARIO_TIMEOUT }, () => {
	it("a folder outside git (lockFolderOf, ownLotFolderOf) -> no lot of its own; the lock folder is the record's folder", () => {
		const root = packageOutsideGit({ files: {} })
		const record = join(root, LOT_FILE)

		expect({
			ownLot: ownLotFolderOf({ cwd: root }),
			lockFolder: lockFolderOf({ worktree: root, record }),
		}).toEqual({ ownLot: undefined, lockFolder: dirname(record) })
	})

	it.each(NO_GIT_WRITERS)(
		'$name in a package outside git -> writes .dialecte/lot.json, exit 0',
		async ({ files, argv, declared }) => {
			const root = packageOutsideGit({ files })

			const written = await lotWriteOf({ root, argv })

			expect(written).toEqual({ exitCode: 0, declared })
		},
	)
})
