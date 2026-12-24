/**
 * The emptying under the record lock that does not happen: the lock held past its deadline, or the lot file a
 * symbolic link the store refuses to replace. Either way the move reports a failure, records the file as pending and
 * leaves it as it is, after its archive is written.
 */
import { createHash } from 'node:crypto'
import {
	existsSync,
	lstatSync,
	readFileSync,
	readlinkSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import {
	createScratchRepository,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { HOLD_SCRIPT, PID_LOCK_MODULE } from '../../../test/two-writers.constants.ts'
import { startHeldChild } from '../../../test/two-writers.ts'
import { gitFolderOf } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { lockWriterOfText } from '../pid-lock.ts'
import { REPLACED_LINK_REFUSAL } from '../store/store.constants.ts'
import {
	HOLD_UNTIL_RELEASED_MS,
	RELEASE_FILE,
	RELEASE_ON_FILE_SCRIPT,
} from '../store/update-record-lock-wait.constants.ts'
import {
	RECORD_LOCK_FILE,
	RECORD_LOCK_REFUSAL,
	RECORD_LOCK_UNKNOWN_START,
} from '../store/update-record.constants.ts'
import {
	EMPTYING_FOLDER_PREFIX,
	EMPTYING_SLOW_TIMEOUT,
	LINK_TARGET_FILE,
} from './archived-declarations-emptying.constants.ts'
import {
	ARCHIVED_BYTES,
	LOT_FILE_PATH,
	PACKAGE_ARCHIVE,
} from './archived-declarations-race.constants.ts'
import { ARCHIVE_PENDING_FILE } from './archived-declarations.constants.ts'
import { moveDeclarations } from './archived-declarations.ts'

import { describe, expect, it } from 'vitest'

import type { MoveAnswer } from './archived-declarations-emptying.types.ts'

function readIfExists(path: string): string | undefined {
	return existsSync(path) ? readFileSync(path, 'utf8') : undefined
}

function sha256Of(text: string): string {
	return createHash('sha256').update(text).digest('hex')
}

/** What the move answered, or the message of the error it threw instead. */
function movedOf(params: { root: string; folder: string }): MoveAnswer {
	try {
		const moved = moveDeclarations({ worktree: params.root, folder: params.folder, owned: true })
		return {
			thrown: undefined,
			failures: moved.map(function failureOf(declaration) {
				return declaration.failure
			}),
			notEmptied: moved.map(function notEmptiedOf(declaration) {
				return declaration.notEmptied
			}),
		}
	} catch (error) {
		return { thrown: (error as Error).message, failures: [], notEmptied: [] }
	}
}

describe('moveDeclarations, an emptying that cannot happen', () => {
	it(
		'slow: the record lock held past the deadline (moveDeclarations) -> a failure names the holder, lot.json is kept, archived, and pending',
		{ timeout: EMPTYING_SLOW_TIMEOUT },
		async () => {
			const root = createScratchRepository({ 'packages/ui/package.json': '{}\n' })
			writeFiles({ root, files: { [LOT_FILE_PATH]: ARCHIVED_BYTES } })
			const folder = temporaryFolder(EMPTYING_FOLDER_PREFIX)
			const file = join(root, LOT_FILE_PATH)
			const lockPath = join(gitFolderOf(root), RECORD_LOCK_FILE)
			const childFolder = temporaryFolder(`${EMPTYING_FOLDER_PREFIX}child-`)
			const held = startHeldChild({
				folder: childFolder,
				hold: HOLD_SCRIPT,
				release: RELEASE_ON_FILE_SCRIPT,
				holdMs: HOLD_UNTIL_RELEASED_MS,
				args: [PID_LOCK_MODULE, lockPath],
			})
			await held.ready
			const holder = lockWriterOfText({ text: readFileSync(lockPath, 'utf8') })

			const answered = movedOf({ root, folder })
			writeFileSync(join(childFolder, RELEASE_FILE), '')
			await held.exited

			expect({
				...answered,
				file: readIfExists(file),
				archive: readIfExists(join(folder, PACKAGE_ARCHIVE)),
				pending: readIfExists(join(folder, ARCHIVE_PENDING_FILE)),
			}).toEqual({
				thrown: undefined,
				notEmptied: ['refused'],
				failures: [
					fillMessage({
						template: RECORD_LOCK_REFUSAL,
						values: {
							path: file,
							pid: String(holder.pid),
							started: holder.started ?? RECORD_LOCK_UNKNOWN_START,
						},
					}),
				],
				file: ARCHIVED_BYTES,
				archive: ARCHIVED_BYTES,
				pending: expect.stringContaining(sha256Of(ARCHIVED_BYTES)),
			})
		},
	)

	it(
		'a lot file that is a symbolic link (moveDeclarations) -> no throw, a failure names the refusal, the link and its target are kept, archived, and pending',
		{ timeout: STORE_CASE_TIMEOUT },
		() => {
			const root = createScratchRepository({ 'packages/ui/package.json': '{}\n' })
			const target = join(temporaryFolder(EMPTYING_FOLDER_PREFIX), LINK_TARGET_FILE)
			writeFileSync(target, ARCHIVED_BYTES)
			const file = join(root, LOT_FILE_PATH)
			writeFiles({ root, files: { [LOT_FILE_PATH]: '' } })
			symlinkAt({ file, target })
			const folder = temporaryFolder(EMPTYING_FOLDER_PREFIX)

			const answered = movedOf({ root, folder })

			expect({
				...answered,
				link: lstatSync(file).isSymbolicLink() ? readlinkSync(file) : undefined,
				target: readIfExists(target),
				archive: readIfExists(join(folder, PACKAGE_ARCHIVE)),
				pending: readIfExists(join(folder, ARCHIVE_PENDING_FILE)),
			}).toEqual({
				thrown: undefined,
				notEmptied: ['thrown'],
				failures: [expect.stringContaining(REPLACED_LINK_REFUSAL)],
				link: target,
				target: ARCHIVED_BYTES,
				archive: ARCHIVED_BYTES,
				pending: expect.stringContaining(sha256Of(ARCHIVED_BYTES)),
			})
		},
	)
})

/** Replaces the file with a symbolic link to `target`. */
function symlinkAt(params: { file: string; target: string }): void {
	rmSync(params.file)
	symlinkSync(params.target, params.file)
}
