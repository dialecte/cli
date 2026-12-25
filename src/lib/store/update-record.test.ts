/** `updateRecord`: the one locked read-modify-write of a record. */
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { runTwoWriters } from '../../../test/two-writers.ts'

import { describe, expect, it } from 'vitest'

const UPDATE_RECORD_MODULE = join(import.meta.dirname, 'update-record.ts')
const ENTRIES_PER_WRITER = 20

/** Each writer adds its own distinct entries, one `updateRecord` each, after the barrier. */
const WRITER_SCRIPT = `
	const { updateRecord } = await import(args[0])
	for (let index = 0; index < Number(args[3]); index += 1) {
		updateRecord({
			path: args[1],
			lockFolder: args[2],
			update: (text) => ({
				text: JSON.stringify({ ...(text === undefined ? {} : JSON.parse(text)), ['writer' + number + '-' + index]: index }) + '\\n',
			}),
		})
	}
`

function expectedKeys(): string[] {
	return [1, 2].flatMap((writer) =>
		Array.from({ length: ENTRIES_PER_WRITER }, (_, index) => `writer${writer}-${index}`),
	)
}

describe('updateRecord, two processes', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('two writers in two processes, each adding its own entries -> every entry survives, and a third reader (a smoke check; whole-file writes are proved by the link rows of replace-whole-folds.test.ts) sees no torn file', async () => {
		const folder = temporaryFolder('update-record-')
		const lockFolder = join(folder, 'locks')
		mkdirSync(lockFolder)
		const path = join(folder, 'record.json')
		const torn: string[] = []

		const { outcomes } = await runTwoWriters({
			folder,
			script: WRITER_SCRIPT,
			args: [
				pathToFileURL(UPDATE_RECORD_MODULE).href,
				path,
				lockFolder,
				String(ENTRIES_PER_WRITER),
			],
			observe: () => {
				if (!existsSync(path)) return
				const text = readFileSync(path, 'utf8')
				try {
					JSON.parse(text)
				} catch {
					torn.push(text.slice(0, 80))
				}
			},
		})

		expect({
			exits: outcomes,
			entries: existsSync(path)
				? Object.keys(JSON.parse(readFileSync(path, 'utf8')) as object).sort()
				: [],
			torn,
		}).toEqual({
			exits: [
				{ exit: 0, stderr: '' },
				{ exit: 0, stderr: '' },
			],
			entries: expectedKeys().sort(),
			torn: [],
		})
	})
})
