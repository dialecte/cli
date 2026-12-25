/**
 * An accept written between the hand-over's archive of a lot file and its emptying: the file is kept (it no longer
 * holds the bytes archived), the pending record takes the new bytes, and the next run archives them once.
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	createScratchRepository,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import {
	HOLD_SCRIPT,
	PID_LOCK_MODULE,
	RELEASE_SCRIPT,
} from '../../../test/two-writers.constants.ts'
import { startHeldChild } from '../../../test/two-writers.ts'
import { gitFolderOf } from '../git.ts'
import { RECORD_LOCK_FILE } from '../store/update-record.constants.ts'
import {
	ARCHIVED_BYTES,
	RACE_HOLD_MS,
	LATE_BYTES,
	LOT_FILE_PATH,
	PACKAGE_ARCHIVE,
	PACKAGE_LANDED_ARCHIVE,
} from './archived-declarations-race.constants.ts'
import { ARCHIVE_PENDING_FILE } from './archived-declarations.constants.ts'
import { moveDeclarations } from './archived-declarations.ts'
import { EMPTY_LOT_DECLARATION } from './handover.constants.ts'

import { describe, expect, it } from 'vitest'

function readIfExists(path: string): string | undefined {
	return existsSync(path) ? readFileSync(path, 'utf8') : undefined
}

describe(
	'moveDeclarations, an accept written after the archive',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it('an accept written between the archive and the emptying (moveDeclarations) -> lot.json is kept, and the next run archives it once', async () => {
			const root = createScratchRepository({ 'packages/ui/package.json': '{}\n' })
			writeFiles({ root, files: { [LOT_FILE_PATH]: ARCHIVED_BYTES } })
			const folder = temporaryFolder('dialecte-archive-race-')
			const file = join(root, LOT_FILE_PATH)

			// a person's accept holds the record lock while the move archives (the archive takes none), writes its line, frees it
			const held = startHeldChild({
				folder: temporaryFolder('dialecte-archive-race-child-'),
				hold: HOLD_SCRIPT,
				release: RELEASE_SCRIPT,
				holdMs: RACE_HOLD_MS,
				args: [PID_LOCK_MODULE, join(gitFolderOf(root), RECORD_LOCK_FILE), file, LATE_BYTES],
			})
			await held.ready

			const first = moveDeclarations({ worktree: root, folder, owned: true })
			await held.exited
			const afterFirst = {
				failed: first.map((declaration) => declaration.failure !== undefined),
				file: readIfExists(file),
				archive: readIfExists(join(folder, PACKAGE_ARCHIVE)),
				pending: readIfExists(join(folder, ARCHIVE_PENDING_FILE)),
			}
			moveDeclarations({ worktree: root, folder, owned: false })
			moveDeclarations({ worktree: root, folder, owned: false })

			expect({
				afterFirst,
				file: readIfExists(file),
				archive: readIfExists(join(folder, PACKAGE_ARCHIVE)),
				landed: readIfExists(join(folder, PACKAGE_LANDED_ARCHIVE)),
			}).toEqual({
				afterFirst: {
					failed: [true],
					file: LATE_BYTES,
					archive: ARCHIVED_BYTES,
					pending: expect.stringContaining(createHash('sha256').update(LATE_BYTES).digest('hex')),
				},
				file: EMPTY_LOT_DECLARATION,
				archive: ARCHIVED_BYTES,
				landed: LATE_BYTES,
			})
		})
	},
)
