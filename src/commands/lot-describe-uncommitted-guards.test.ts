/** `lot describe` of a worktree with no uncommitted change goes on as before (the commit-first hold does not refuse it). */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { recordingHost } from '../../test/land-lot.ts'
import { LOT_MESSAGE, LOT_NAME } from '../../test/lot-describe.constants.ts'
import { changeRequestLot } from '../../test/lot-describe.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runLotDescribe } from './lot-describe.ts'

import { describe, expect, it } from 'vitest'

describe('lot describe - a committed worktree', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('--print on a clean tree -> the rendered text, exit 0, the host never asked', () => {
		const lot = changeRequestLot()
		const { host, calls } = recordingHost()

		const result = runLotDescribe({
			cwd: lot.workspace.repository,
			argv: [LOT_NAME, '--print'],
			host,
		})

		expect(result.exitCode).toBe(0)
		expect(calls).toEqual([])
		expect(result.output.split('\n')[0]).toBe(`title: ${LOT_MESSAGE}`)
	})

	it('the sending form on a clean tree, an open change request that reads otherwise -> sent, exit 0, the sent record written', () => {
		const lot = changeRequestLot()
		const { host, calls } = recordingHost({
			existing: {
				number: 7,
				url: 'https://host.test/pull/7',
				title: 'merge: main into feat/x',
				body: '',
				state: 'open',
				draft: true,
				queued: false,
				head: '',
			},
		})

		const result = runLotDescribe({ cwd: lot.workspace.repository, argv: [LOT_NAME], host })

		expect(result.exitCode).toBe(0)
		expect(calls).toContain(`edit 7 "${LOT_MESSAGE}"`)
		expect(existsSync(join(lot.lotFolder, STORE_FILES.sentBody))).toBe(true)
	})
})
