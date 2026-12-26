/** The summary line of a sweep: the sweep's own labels, then the labels of the kept kinds. */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import {
	SWEEP_KIND_LABELS,
	SWEEP_LINE,
	SWEEP_REASON_COUNT,
	SWEEP_REASON_SEPARATOR,
} from './sweep-settled.constants.ts'
import { sweepLineOf } from './sweep-settled.ts'

import { describe, expect, it } from 'vitest'

import type { SweepRun } from './sweep-settled.types.ts'

/** One reason's count as the line says it. */
function countOf(params: { count: number; reason: string }): string {
	const { count, reason } = params
	return fillMessage({ template: SWEEP_REASON_COUNT, values: { count: String(count), reason } })
}

describe('the summary line of a sweep', () => {
	it('`sweepOf` line, every kind and two kinds of keep → kinds in constant order, then the keep labels in constant order', () => {
		const run: SweepRun = {
			candidates: ['0001-repo-x', '0003-repo-z', '0004-repo-a', '0005-repo-b'],
			closed: [
				{ lot: '0001-repo-x', item: 'worktree', path: '/work/x' },
				{ lot: '0005-repo-b', item: 'worktree', path: '/work/b' },
			],
			kept: [
				{
					lot: '0001-repo-x',
					item: 'throwaway',
					path: '/work/x-round-1',
					reason: 'second',
					keepKind: 'inUse',
				},
				{
					lot: '0003-repo-z',
					item: 'worktree',
					path: '/work/z',
					reason: 'first',
					keepKind: 'ownFiles',
				},
				{
					lot: '0004-repo-a',
					item: 'worktree',
					path: '/work/a',
					reason: 'first',
					keepKind: 'ownFiles',
				},
			],
			hostUnread: ['0002-repo-y'],
			leftLots: [{ lot: '0007-repo-d', reason: 'unreadable: /store/0007-repo-d' }],
			reclaimed: [],
			staleLots: ['0001-repo-x'],
			reclaimFailed: undefined,
			counts: {
				kinds: { unreadable: 1, staleRegistration: 1, hostUnread: 1, notSettled: 2 },
				keeps: { inUse: 1, ownFiles: 2 },
			},
		}

		expect(sweepLineOf({ run, outside: 3 })).toBe(
			fillMessage({
				template: SWEEP_LINE,
				values: {
					n: '8',
					c: '2',
					m: '8',
					reasons: [
						countOf({ count: 2, reason: SWEEP_KIND_LABELS.notSettled }),
						countOf({ count: 1, reason: SWEEP_KIND_LABELS.hostUnread }),
						countOf({ count: 1, reason: SWEEP_KIND_LABELS.staleRegistration }),
						countOf({ count: 1, reason: SWEEP_KIND_LABELS.unreadable }),
						countOf({ count: 2, reason: 'uncommitted only' }),
						countOf({ count: 1, reason: 'in use' }),
					].join(SWEEP_REASON_SEPARATOR),
					o: '3',
				},
			}),
		)
	})
})
