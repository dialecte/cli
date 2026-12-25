/**
 * `lot land` and `lot snapshot` hold the run lock of the lot (or of the hand-over folder) they move or read: started
 * while another run holds it they are refused at once, before anything is pushed or written. The run in progress is a
 * real second process that takes the `run.lock` of the folder.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { recordingHost } from '../../test/land-lot.ts'
import { commitOwn, startedLotOf } from '../../test/landing-lot.ts'
import {
	createScratchRepository,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { busyLineOf, busyTailOf, holdRunLock } from '../../test/two-writers.ts'
import { LANDED_FILE } from '../lib/landing/landed-record.constants.ts'
import { lockWriterOfText } from '../lib/pid-lock.ts'
import { runLotLand } from './lot-land.ts'
import { runRecord } from './record.ts'

import { describe, expect, it } from 'vitest'

/** The output read as JSON; the text itself when it is not JSON (a case then fails on its assertion, never on a parse). */
function jsonOrText(output: string): unknown {
	try {
		return JSON.parse(output) as unknown
	} catch {
		return output
	}
}

describe('lot land and lot snapshot under the run lock', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('lot land of a landable lot while another run holds it (landLot) → exit 1 with the busy line naming the lot, nothing asked of the host, no landed record', async () => {
		const lot = startedLotOf()
		commitOwn({ lot, file: 'src/dataflow/own.ts' })
		const held = holdRunLock({ lockFolder: lot.lotFolder })
		await held.ready
		const holder = held.holder()
		const { host, calls } = recordingHost()

		const result = runLotLand({ cwd: lot.workspace.repository, argv: [lot.name], host })
		await held.release()

		expect({
			exitCode: result.exitCode,
			output: result.output,
			writes: calls.filter((call) => !call.startsWith('read ')),
			landed: existsSync(join(lot.lotFolder, LANDED_FILE)),
		}).toEqual({
			exitCode: 1,
			output: busyLineOf({ name: lot.name, pid: holder.pid ?? 0, started: holder.started ?? '' }),
			writes: [],
			landed: false,
		})
	})

	it('lot land of a landable lot (landLot) → holds the lot run lock during its host calls: run.lock names this process at the first write, and is gone once land returned', () => {
		const lot = startedLotOf()
		commitOwn({ lot, file: 'src/dataflow/own.ts' })
		const lockPath = join(lot.lotFolder, 'run.lock')
		const recording = recordingHost()
		let holderAtFirstWrite: number | undefined
		let seen = false
		const host: typeof recording.host = {
			...recording.host,
			openChangeRequest: function openWatched(call) {
				if (!seen) {
					seen = true
					holderAtFirstWrite = existsSync(lockPath)
						? lockWriterOfText({ text: readFileSync(lockPath, 'utf8') }).pid
						: undefined
				}
				return recording.host.openChangeRequest(call)
			},
		}

		runLotLand({ cwd: lot.workspace.repository, argv: [lot.name], host })

		expect({ holderAtFirstWrite, lockAfter: existsSync(lockPath) }).toEqual({
			holderAtFirstWrite: process.pid,
			lockAfter: false,
		})
	})

	it('lot land --json while another run holds the lot → the shared refusal document: the busy line as error, next null', async () => {
		const lot = startedLotOf()
		commitOwn({ lot, file: 'src/dataflow/own.ts' })
		const held = holdRunLock({ lockFolder: lot.lotFolder })
		await held.ready
		const holder = held.holder()

		const result = runLotLand({
			cwd: lot.workspace.repository,
			argv: [lot.name, '--json'],
			host: recordingHost().host,
		})
		await held.release()

		expect({ exitCode: result.exitCode, document: jsonOrText(result.output) }).toMatchObject({
			exitCode: 1,
			document: {
				error: busyLineOf({ name: lot.name, pid: holder.pid ?? 0, started: holder.started ?? '' }),
				next: null,
			},
		})
	})

	it('lot snapshot of a hand-over folder while another run holds it (takeSnapshot) → exit 1 with the busy line, no round written', async () => {
		const root = createScratchRepository({ 'a.ts': 'a\n' })
		writeFiles({ root, files: { 'a.ts': 'b\n' } })
		const folder = temporaryFolder('dialecte-handover-')
		const held = holdRunLock({ lockFolder: folder })
		await held.ready
		const holder = held.holder()
		const before = readdirSync(folder).sort()

		const result = runRecord({ cwd: root, argv: ['snapshot', folder, '--round', '1'] })
		const folderAfter = readdirSync(folder).sort()
		await held.release()

		expect({
			exitCode: result.exitCode,
			busy: result.output.includes(
				busyTailOf({ pid: holder.pid ?? 0, started: holder.started ?? '' }),
			),
			folderAfter,
		}).toEqual({ exitCode: 1, busy: true, folderAfter: before })
	})
})
