/**
 * The watch of a print run: one reading before the run, one after, and the line that names what differs, never
 * its value. The readings are maps written out; `deps.out` is collected.
 */
import { fingerprintWatchOf } from './fingerprint-watch.ts'

import { describe, expect, it } from 'vitest'

import type { StationRunRefusal, StationRunRefusalId } from '../station/station-run.types.ts'

type Reading = ReadonlyMap<string, string> | StationRunRefusal

const UNREADABLE_ID: string = 'fingerprint-unreadable'

const REFUSED: StationRunRefusal = {
	refusal: UNREADABLE_ID as StationRunRefusalId,
	line: 'what git and npm load in the worktree /work/a could not be read: broken',
}

function mapOf(entries: Record<string, string>): ReadonlyMap<string, string> {
	return new Map(Object.entries(entries))
}

/** A map of `count` names `hook n00`, `hook n01`, ... every value `value`. */
function manyOf(params: { count: number; value: string }): ReadonlyMap<string, string> {
	return new Map(
		Array.from({ length: params.count }, (_, index) => [
			`hook n${String(index).padStart(2, '0')}`,
			params.value,
		]),
	)
}

/** Deps answering the two readings in turn, and what was read and said through them. */
function recordedOf(params: { before: Reading; after: Reading; out?(line: string): void }) {
	const readings = [params.before, params.after]
	const read: string[] = []
	const lines: string[] = []
	const deps = {
		fingerprintAt: ({ worktree }: { worktree: string }) => {
			read.push(worktree)
			return readings[Math.min(read.length, readings.length) - 1] ?? params.after
		},
		out: params.out ?? ((line: string) => lines.push(line)),
	}
	return { deps, read, lines }
}

/** The watch of an answer; a refusal is thrown. */
function watchOf(answer: ReturnType<typeof fingerprintWatchOf>) {
	if ('refusal' in answer) throw new Error(`the watch was refused: ${answer.line}`)
	return answer
}

describe('fingerprintWatchOf: what differs between the two readings -> one detail naming it', () => {
	it.each<{ name: string; before: Reading; after: Reading; detail: string | undefined }>([
		{
			name: 'equal maps -> undefined',
			before: mapOf({ '.npmrc': '1', 'hook pre-commit': '2' }),
			after: mapOf({ 'hook pre-commit': '2', '.npmrc': '1' }),
			detail: undefined,
		},
		{
			name: 'a changed, an added and a removed name -> the three, sorted',
			before: mapOf({ 'hook pre-push': '1', 'git setting core.fsmonitor': '2', '.npmrc': '3' }),
			after: mapOf({ 'hook pre-push': '9', 'hook pre-commit': '4', '.npmrc': '3' }),
			detail:
				'changed during the run: git setting core.fsmonitor, hook pre-commit, hook pre-push; nothing was undone, look before the next git or npm command',
		},
		{
			name: 'twelve names -> ten of them and how many more',
			before: manyOf({ count: 12, value: '1' }),
			after: manyOf({ count: 12, value: '2' }),
			detail:
				'changed during the run: hook n00, hook n01, hook n02, hook n03, hook n04, hook n05, hook n06, hook n07, hook n08, hook n09 and 2 more; nothing was undone, look before the next git or npm command',
		},
		{
			name: 'the second reading refused -> its line and to look first',
			before: mapOf({ '.npmrc': '1' }),
			after: REFUSED,
			detail:
				'what git and npm load in the worktree /work/a could not be read: broken; look before the next git or npm command',
		},
	])('$name', ({ before, after, detail }) => {
		const { deps } = recordedOf({ before, after })

		expect(watchOf(fingerprintWatchOf({ worktree: '/work/a', deps })).change()).toBe(detail)
	})
})

/** `change()` asked twice on a watch just built: both answers, and the worktrees read before and after. */
function changedTwiceOf(params: { answer: ReturnType<typeof fingerprintWatchOf>; read: string[] }) {
	const watch = watchOf(params.answer)
	const readAtStart = [...params.read]
	return { readAtStart, answers: [watch.change(), watch.change()], read: params.read }
}

/** `say()` asked twice: the lines said. */
function saidTwiceOf(params: {
	answer: ReturnType<typeof fingerprintWatchOf>
	lines: string[]
}): string[] {
	const watch = watchOf(params.answer)
	watch.say()
	watch.say()
	return params.lines
}

const CHANGED = { before: mapOf({ '.npmrc': '1' }), after: mapOf({ '.npmrc': '2' }) }

const NPM_DETAIL =
	'changed during the run: .npmrc; nothing was undone, look before the next git or npm command'

describe('fingerprintWatchOf: read and said at most once', () => {
	it('change() twice -> one reading before the run, one second reading, the same detail', () => {
		const { deps, read } = recordedOf(CHANGED)

		expect(
			changedTwiceOf({ answer: fingerprintWatchOf({ worktree: '/work/a', deps }), read }),
		).toEqual({
			readAtStart: ['/work/a'],
			answers: [NPM_DETAIL, NPM_DETAIL],
			read: ['/work/a', '/work/a'],
		})
	})

	it('say() twice -> one line', () => {
		const { deps, lines } = recordedOf(CHANGED)

		expect(
			saidTwiceOf({ answer: fingerprintWatchOf({ worktree: '/work/a', deps }), lines }),
		).toEqual([`runner: ${NPM_DETAIL}`])
	})

	it('say() with nothing changed -> no line', () => {
		const { deps, lines } = recordedOf({ before: CHANGED.before, after: CHANGED.before })

		expect(
			saidTwiceOf({ answer: fingerprintWatchOf({ worktree: '/work/a', deps }), lines }),
		).toEqual([])
	})

	it('an `out` that throws -> say() returns', () => {
		const { deps } = recordedOf({
			...CHANGED,
			out: () => {
				throw new Error('the stream is gone')
			},
		})

		expect(() => {
			watchOf(fingerprintWatchOf({ worktree: '/work/a', deps })).say()
		}).not.toThrow()
	})

	it('the first reading refused -> the refusal itself is answered', () => {
		expect(
			fingerprintWatchOf({
				worktree: '/work/a',
				deps: { fingerprintAt: () => REFUSED, out: () => undefined },
			}),
		).toEqual(REFUSED)
	})
})
