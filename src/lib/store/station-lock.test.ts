/**
 * `underStationLock`: `work` runs under `<lot folder>/station.lock`, freed however it ends; a holder refuses the take,
 * a lock file that cannot be made fails it, and neither runs `work`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { underStationLock } from './station-lock.ts'

import { describe, expect, it, vi } from 'vitest'

describe('underStationLock', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('U1: work that throws -> the error passes through, the lock file is gone, the next call answers its value', () => {
		const lotFolder = temporaryFolder('station-lock-throw-')
		const lockPath = join(lotFolder, 'station.lock')
		let heldDuringWork = false

		function first() {
			return underStationLock({
				lotFolder,
				work: function throwingWork() {
					heldDuringWork = existsSync(lockPath)
					throw new Error('the work failed')
				},
			})
		}

		expect(first).toThrow('the work failed')
		expect({
			heldDuringWork,
			lockAfter: existsSync(lockPath),
			next: underStationLock({ lotFolder, work: () => 'done' }),
		}).toEqual({ heldDuringWork: true, lockAfter: false, next: { value: 'done' } })
	})

	it('U2: a lock naming a live pid and no start time -> refused with the unconfirmed line naming the lock, work never run', () => {
		const lotFolder = temporaryFolder('station-lock-unconfirmed-')
		const lockPath = join(lotFolder, 'station.lock')
		const holder = process.ppid
		writeFileSync(lockPath, `${holder}\n`)
		const work = vi.fn()

		expect({ take: underStationLock({ lotFolder, work }), runs: work.mock.calls.length }).toEqual({
			take: {
				refused: expect.stringContaining(
					`the stations of ${basename(lotFolder)} are locked by process ${holder} and its start time is not recorded: if process ${holder} is not running this cli, remove ${lockPath}`,
				),
			},
			runs: 0,
		})
	})

	it('U3: a lot folder that does not exist -> failed, holding the error, work never run', () => {
		const lotFolder = join(temporaryFolder('station-lock-missing-'), 'no-such-lot')
		const work = vi.fn()

		expect({ take: underStationLock({ lotFolder, work }), runs: work.mock.calls.length }).toEqual({
			take: { failed: expect.objectContaining({ code: 'ENOENT' }) },
			runs: 0,
		})
	})
})

/** The command page's text between `from` and the next `to`, every run of white space one space; empty when absent. */
function partOfLotPage(params: { from: string; to: RegExp }): string {
	const file = join(import.meta.dirname, '../../../doc/commands/lot.md')
	const text = readFileSync(file, 'utf8').replace(/\s+/g, ' ')
	const at = text.indexOf(params.from)
	return at === -1 ? '' : (text.slice(at + params.from.length).split(params.to)[0] ?? '')
}

describe('the lot page of the commands on the station lock', () => {
	it('T1: doc/commands/lot.md -> carries the refusal words, the station note says a start or an end waits up to 10 s then is refused, and its exit code 1 names it', () => {
		const note = partOfLotPage({
			from: 'station - appends one station event',
			to: /station start reviewer\|fixer\|adjudicator - /,
		})
		const exitOne = partOfLotPage({ from: '1 station:', to: / [1-9] [a-z][a-z -]*: / })
		const page = partOfLotPage({ from: '', to: /$/ })

		expect({
			refusal:
				/the stations of <lot> are locked by process <pid>[^;]{0,80}wait for it or stop it/.test(
					page,
				),
			noteWaits: /waits up to 10 s for another/.test(note),
			noteRefuses: /refused \(exit 1, nothing written\)/.test(note),
			exitCodeNamesIt: /lock|wait/.test(exitOne),
		}).toEqual({ refusal: true, noteWaits: true, noteRefuses: true, exitCodeNamesIt: true })
	})
})
