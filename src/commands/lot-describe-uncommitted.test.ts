/**
 * `lot describe` holds first that the lot worktree has no uncommitted change, `--print` included: it is refused before
 * any record is read or any host call, whatever else the records say, and nothing is sent or written.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { commitFirstLineFor } from '../../test/commit-first.ts'
import { recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { changeRequestLot } from '../../test/lot-describe.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runLotDescribe } from './lot-describe.ts'

import { describe, expect, it } from 'vitest'

import type { ChangeRequest } from '../lib/host/host.types.ts'

const UNTRACKED = 'src/new.ts'

/** The lot's open pull request #7 as the host holds it: the sending form would edit it. */
const OPEN: ChangeRequest = {
	number: 7,
	url: 'https://host.test/pull/7',
	title: 'merge: main into feat/x',
	body: '',
	state: 'open',
	draft: true,
	queued: false,
	head: '',
}

describe(
	'lot describe - an uncommitted worktree is refused first',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each([
			{ label: '--print', argv: [LOT_NAME, '--print'], print: true },
			{ label: 'the sending form', argv: [LOT_NAME], print: false },
		])(
			'$label, an untracked lot file -> exit 1, the describe line, the host never asked, no sent record',
			({ argv, print }) => {
				const lot = changeRequestLot()
				writeFiles({ root: lot.worktree, files: { [UNTRACKED]: 'export {}\n' } })
				const { host, calls } = recordingHost({ existing: OPEN })

				const result = runLotDescribe({ cwd: lot.workspace.repository, argv, host })

				expect(result.exitCode).toBe(1)
				expect(result.output).toBe(
					commitFirstLineFor({ verb: 'describe', lot: LOT_NAME, paths: [UNTRACKED], print }),
				)
				expect(result.output).toContain(UNTRACKED)
				expect(calls).toEqual([])
				expect(existsSync(join(lot.lotFolder, STORE_FILES.sentBody))).toBe(false)
			},
		)

		it('a record naming a file left uncommitted -> the commit-first line, not the path-outside-the-tree rewrite hint', () => {
			const lot = changeRequestLot({
				brief: {
					steps: [
						{ title: 'x', spec: '## Step 1', behaviours: [`x asked in ${UNTRACKED} -> one`] },
					],
				},
			})
			writeFiles({ root: lot.worktree, files: { [UNTRACKED]: 'export {}\n' } })
			const { host, calls } = recordingHost()

			const result = runLotDescribe({ cwd: lot.workspace.repository, argv: [LOT_NAME], host })

			expect(result.exitCode).toBe(1)
			expect(result.output).toBe(
				commitFirstLineFor({ verb: 'describe', lot: LOT_NAME, paths: [UNTRACKED] }),
			)
			expect(result.output).toContain(UNTRACKED)
			expect(calls).toEqual([])
			expect(existsSync(join(lot.lotFolder, STORE_FILES.sentBody))).toBe(false)
		})
	},
)
