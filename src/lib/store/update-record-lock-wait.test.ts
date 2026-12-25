/** `updateRecord`, a lock held past the deadline: a verb's refusal names the holder; a throwing update frees the lock. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { createVitestPackage } from '../../../test/scratch-vitest-package.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { HOLD_SCRIPT, PID_LOCK_MODULE } from '../../../test/two-writers.constants.ts'
import { startHeldChild } from '../../../test/two-writers.ts'
import { runTdd } from '../../commands/tdd.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { lockWriterOfText } from '../pid-lock.ts'
import { ledgerPath } from '../tdd/tdd-files.ts'
import { LEDGER_LOCK_REFUSAL } from '../tdd/tdd.constants.ts'
import { lockFolderOf } from './lock-folder.ts'
import {
	ADD_STUB,
	ADD_TEST,
	LOCK_WAIT_CASE_TIMEOUT,
	RELEASE_FILE,
	RELEASE_ON_FILE_SCRIPT,
	HOLD_UNTIL_RELEASED_MS,
	TDD_NOW,
	UPDATE_FAILURE,
	WRITTEN_TEXT,
} from './update-record-lock-wait.constants.ts'
import {
	RECORD_LOCK_FILE,
	RECORD_LOCK_REFUSAL,
	RECORD_LOCK_UNKNOWN_START,
} from './update-record.constants.ts'
import { updateRecord } from './update-record.ts'

import { describe, expect, it } from 'vitest'

/** The ledger's text, or `null` while it is not written. */
function ledgerTextOf(root: string): string | null {
	return existsSync(ledgerPath(root)) ? readFileSync(ledgerPath(root), 'utf8') : null
}

/** The first line of `output` that starts with `prefix`. */
function lineStartingWith(params: { output: string; prefix: string }): string | undefined {
	return params.output.split('\n').find(function startsWithPrefix(line) {
		return line.startsWith(params.prefix)
	})
}

describe('updateRecord, the lock wait', () => {
	it(
		'slow: a lock held past the 10 s deadline (tdd red) -> refuses naming the holder with the receipts-not-written suffix, exit 1, ledger not written',
		{ timeout: LOCK_WAIT_CASE_TIMEOUT },
		async () => {
			const root = createVitestPackage({
				files: { 'src/add.ts': ADD_STUB, 'src/a.test.ts': ADD_TEST },
			})
			writeFiles({ root, files: { 'src/a.test.ts': `${ADD_TEST}\n` } })
			const lockPath = join(
				lockFolderOf({ worktree: root, record: ledgerPath(root) }),
				RECORD_LOCK_FILE,
			)
			const ledgerBefore = ledgerTextOf(root)
			const childFolder = temporaryFolder('lock-wait-')
			const held = startHeldChild({
				folder: childFolder,
				hold: HOLD_SCRIPT,
				release: RELEASE_ON_FILE_SCRIPT,
				holdMs: HOLD_UNTIL_RELEASED_MS,
				args: [PID_LOCK_MODULE, lockPath],
			})
			await held.ready
			const holder = lockWriterOfText({ text: readFileSync(lockPath, 'utf8') })

			const outcome = await runTdd({ cwd: root, argv: ['red'], now: () => TDD_NOW })
			writeFileSync(join(childFolder, RELEASE_FILE), '')
			await held.exited

			expect({
				exitCode: outcome.exitCode,
				refusalLine: lineStartingWith({ output: outcome.output, prefix: 'tdd red: ' }),
				ledgerUnchanged: ledgerTextOf(root) === ledgerBefore,
			}).toEqual({
				exitCode: 1,
				refusalLine: `tdd red: ${fillMessage({
					template: LEDGER_LOCK_REFUSAL,
					values: {
						refusal: fillMessage({
							template: RECORD_LOCK_REFUSAL,
							values: {
								path: ledgerPath(root),
								pid: String(holder.pid),
								started: holder.started ?? RECORD_LOCK_UNKNOWN_START,
							},
						}),
					},
				})}`,
				ledgerUnchanged: true,
			})
		},
	)

	it(
		'an update that throws -> the error propagates, the lock file is gone, and the next update writes at once',
		{ timeout: STORE_CASE_TIMEOUT },
		() => {
			const folder = temporaryFolder('lock-throw-')
			const lockFolder = join(folder, 'locks')
			mkdirSync(lockFolder)
			const path = join(folder, 'record.txt')

			let thrown = ''
			try {
				updateRecord({
					path,
					lockFolder,
					update: function failingUpdate() {
						throw new Error(UPDATE_FAILURE)
					},
				})
			} catch (error) {
				thrown = (error as Error).message
			}
			const lockLeft = existsSync(join(lockFolder, RECORD_LOCK_FILE))
			const next = updateRecord({
				path,
				lockFolder,
				update: function writeAtOnce() {
					return { text: WRITTEN_TEXT }
				},
			})

			expect({ thrown, lockLeft, next, text: readFileSync(path, 'utf8') }).toEqual({
				thrown: UPDATE_FAILURE,
				lockLeft: false,
				next: { written: WRITTEN_TEXT },
				text: WRITTEN_TEXT,
			})
		},
	)
})
