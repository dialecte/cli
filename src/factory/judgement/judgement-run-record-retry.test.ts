/**
 * The write of a run's end tried a second time. The failure is real: a `git` first on PATH that ends itself by a signal
 * at the swap of the ref, then hands every other call to the git of the machine.
 */
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'

import { temporaryFolder, temporaryRepository } from '../records/__tests__/record-repository.ts'
import { ENDED_BODY, STARTED_BODY, decemberOf, recordOf } from './__tests__/run-record-kit.ts'
import { keepJudgementRun } from './judgement-run-record.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { KeptRun } from './judgement-run-record.types.ts'

const STARTED_AT = '2026-12-15T10:00:00.000Z'
const ENDED_AT = '2026-12-15T10:05:00.000Z'

const SWAP_KILLED = 'ref: git update-ref: ended by SIGINT'

/**
 * - `before-move`: the first swap is ended before git ran
 * - `after-move`: the first swap moves the ref and is then ended, and so is the next read of the ref
 * - `every-swap`: every swap is ended before git ran
 */
type Failure = 'before-move' | 'after-move' | 'every-swap'

/** Puts the failing `git` first on PATH; it answers how many calls it has ended so far. */
function failingGit(failure: Failure): () => number {
	const folder = temporaryFolder()
	const real = execFileSync('which', ['git']).toString().trim()
	const log = join(folder, 'ended')
	const readToFail = join(folder, 'read-to-fail')
	const script = `#!/bin/sh
end() { echo ended >> '${log}'; kill -INT $$; }
for argument in "$@"; do
	case "$argument" in
		update-ref)
			if [ '${failure}' = every-swap ]; then end; fi
			if [ ! -e '${log}' ]; then
				if [ '${failure}' = after-move ]; then '${real}' "$@"; : > '${readToFail}'; fi
				end
			fi
			;;
		for-each-ref)
			if [ -e '${readToFail}' ]; then rm '${readToFail}'; end; fi
			;;
	esac
done
exec '${real}' "$@"
`
	const shim = join(folder, 'git')
	writeFileSync(shim, script)
	chmodSync(shim, 0o755)
	vi.stubEnv('PATH', `${folder}${delimiter}${process.env.PATH}`)
	return function endedCalls() {
		return existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).length : 0
	}
}

/** A repository with the start of a run kept by the git of the machine. */
function startedRun(): { root: string; start: KeptRun } {
	const root = temporaryRepository()
	const start = keepJudgementRun({
		root,
		body: STARTED_BODY,
		now: new Date(STARTED_AT),
	})
	return { root, start: start as KeptRun }
}

function keptEnd(params: { root: string; start?: KeptRun }) {
	return keepJudgementRun({
		...params,
		body: ENDED_BODY,
		now: new Date(ENDED_AT),
	})
}

afterEach(() => {
	vi.unstubAllEnvs()
})

describe('keepJudgementRun: a write that fails once -> tried again with the same id, the end kept once', () => {
	it.each<{ name: string; failure: Failure; ended: number }>([
		{
			name: 'the git child of the swap ended by a signal',
			failure: 'before-move',
			ended: 1,
		},
		{
			name: 'the ref moved, the swap and the read after it ended by a signal',
			failure: 'after-move',
			ended: 2,
		},
	])('$name', ({ failure, ended }) => {
		const { root, start } = startedRun()
		const endedCalls = failingGit(failure)

		const answer = keptEnd({ root, start })

		expect(answer).toEqual({ id: expect.any(String), month: '2026-12' })
		expect(endedCalls()).toBe(ended)
		expect(decemberOf({ root })).toEqual([
			recordOf({ kept: start, at: STARTED_AT, body: STARTED_BODY }),
			recordOf({
				kept: answer as KeptRun,
				at: ENDED_AT,
				body: ENDED_BODY,
				supersedes: [start.id],
			}),
		])
	})

	it('no start kept -> the one end', () => {
		const root = temporaryRepository()
		const endedCalls = failingGit('before-move')

		const answer = keptEnd({ root })

		expect(answer).toEqual({ id: expect.any(String), month: '2026-12' })
		expect(endedCalls()).toBe(1)
		expect(decemberOf({ root })).toEqual([
			recordOf({ kept: answer as KeptRun, at: ENDED_AT, body: ENDED_BODY }),
		])
	})
})

describe('keepJudgementRun: a write that always fails -> the fault, the start alone', () => {
	it('every swap ended by a signal', () => {
		const { root, start } = startedRun()
		failingGit('every-swap')

		expect(keptEnd({ root, start })).toEqual({ faults: [SWAP_KILLED] })
		expect(decemberOf({ root })).toEqual([
			recordOf({ kept: start, at: STARTED_AT, body: STARTED_BODY }),
		])
	})
})
