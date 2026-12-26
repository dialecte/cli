/**
 * `lot station start --reopen` of a merged lot while the main checkout's package.json cannot be read: whether the lot is
 * merged is read there, so the start is refused naming that file, nothing written; a readable one refuses it as merged.
 */
import { realpathSync } from 'node:fs'

import { recordingHost } from '../../test/land-lot.ts'
import { LOT_NAME } from '../../test/lot-describe.constants.ts'
import { reopenableLot, startIn } from '../../test/reopen-lot.ts'
import { recordsOf, reopenWords, stateNameOf } from '../../test/reopen-station.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A `--reopen` start of a lot merged by git, the main checkout's package.json holding `text`: the answer and what it wrote. */
function reopenOfMerged(params: { text: string }) {
	const lot = reopenableLot()
	git({ root: lot.worktree, args: ['push', '-q', 'origin', 'feat/x:main'] })
	git({ root: lot.worktree, args: ['fetch', '-q', 'origin'] })
	writeFiles({ root: lot.workspace.repository, files: { 'package.json': params.text } })
	const before = recordsOf(lot)
	const { host, calls } = recordingHost()
	const answered = startIn({ lot, words: reopenWords(), host })
	const after = recordsOf(lot)
	return {
		lot,
		observed: {
			exitCode: answered.exitCode,
			output: answered.output,
			events: after.events.length - before.events.length,
			transitions: after.transitions.length - before.transitions.length,
			state: stateNameOf(lot),
			hostCalls: calls,
		},
	}
}

const NOTHING_WRITTEN = { exitCode: 2, events: 0, transitions: 0, state: 'ready', hostCalls: [] }

describe(
	'lot station start --reopen: a merged lot, the main checkout read',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each([
			['no JSON', '{ not json\n', 'it is not JSON'],
			[
				'a dialecte.risk.high that is a text',
				'{ "dialecte": { "risk": { "high": "src/**" } } }\n',
				'"dialecte.risk.high" must be a list of globs',
			],
		])('its package.json holding %s -> refused naming the file', (_name, text, words) => {
			const { lot, observed } = reopenOfMerged({ text })

			expect(observed).toEqual({
				...NOTHING_WRITTEN,
				output: `lot station: ${realpathSync(lot.workspace.repository)}/package.json cannot be read: ${words}, so whether ${LOT_NAME} is merged is not known: nothing was written; fix package.json, then run the start again`,
			})
		})

		// guard: green at the base too
		it('its package.json reads -> refused as merged already', () => {
			const { lot, observed } = reopenOfMerged({ text: '{ "name": "demo" }\n' })

			expect(observed).toEqual({
				...NOTHING_WRITTEN,
				output: `lot station: ${LOT_NAME} is merged (tip ${lot.head.slice(0, 12)}): there is nothing to reopen; dialecte lot close ${LOT_NAME} records it`,
			})
		})
	},
)
