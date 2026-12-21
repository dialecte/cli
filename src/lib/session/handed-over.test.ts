/**
 * `handedOverOf` (CB1 section 3.2 and section 1, "Handed-over state"): the state the walk's timeline says the last
 * station or check handed over, against a real git worktree: partial, both hashes, the handing entry, and the
 * uncommitted count (the paths the state hash leaves out are not counted).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createScratchRepository, temporaryFolder } from '../../../test/scratch-repository.ts'
import { computeStateHash } from '../gate-records/state-hash.ts'
import { handedOverOf } from './handed-over.ts'

import { describe, expect, it } from 'vitest'

import type { TimelineEntry } from '../store/next-station.types.ts'
import type { HandedOver } from './handed-over.types.ts'

const SEED = { 'src/a.ts': 'export const a = 1\n' }
const END_AT = '2026-11-30T10:00:00.000Z'
const CHECK_AT = '2026-11-30T10:05:00.000Z'

/** A station end entry of the timeline, carrying a hash when given. */
function stationEnd(params: { stateHash?: string; at?: string }): TimelineEntry {
	return {
		kind: 'station.end',
		run: 'run-1',
		station: 'implementer',
		step: 1,
		at: params.at ?? END_AT,
		...(params.stateHash === undefined ? {} : { stateHash: params.stateHash }),
	}
}

/** A passing check entry of the timeline, carrying a hash when given. */
function check(params: { stateHash?: string; at?: string; throwaway?: boolean }): TimelineEntry {
	return {
		kind: 'check',
		check: 'gate-fast',
		passed: true,
		throwaway: params.throwaway ?? false,
		at: params.at ?? CHECK_AT,
		...(params.stateHash === undefined ? {} : { stateHash: params.stateHash }),
	}
}

/** Writes a file into the repository (uncommitted). */
function write(params: { root: string; path: string; content: string }): void {
	const file = join(params.root, params.path)
	mkdirSync(join(file, '..'), { recursive: true })
	writeFileSync(file, params.content)
}

type Arranged = { timeline: TimelineEntry[]; worktree: string; hashes: string[] }

type Row = {
	name: string
	arrange: () => Arranged
	expected: (arranged: Arranged) => HandedOver | Record<string, unknown>
}

/** The state hash of the worktree as it is now, pushed to `hashes`. */
function hashNow(params: { root: string; hashes: string[] }): string {
	const hash = computeStateHash(params.root)
	params.hashes.push(hash)
	return hash
}

const ROWS: Row[] = [
	{
		name: 'a station end whose hash equals the tree → not partial although files are uncommitted, uncommitted counted',
		arrange: () => {
			const root = createScratchRepository(SEED)
			write({ root, path: 'src/b.ts', content: 'export const b = 2\n' })
			const hashes: string[] = []
			const hash = hashNow({ root, hashes })

			return { timeline: [stationEnd({ stateHash: hash })], worktree: root, hashes }
		},
		expected: ({ hashes }) => ({
			partial: false,
			current: hashes[0],
			recorded: hashes[0],
			last: { kind: 'station.end', at: END_AT, station: 'implementer' },
			uncommitted: 1,
		}),
	},
	{
		name: 'a file changed after the end → partial, both hashes given',
		arrange: () => {
			const root = createScratchRepository(SEED)
			write({ root, path: 'src/b.ts', content: 'export const b = 2\n' })
			const hashes: string[] = []
			const handed = hashNow({ root, hashes })
			write({ root, path: 'src/b.ts', content: 'export const b = 3\n' })
			hashNow({ root, hashes })

			return { timeline: [stationEnd({ stateHash: handed })], worktree: root, hashes }
		},
		expected: ({ hashes }) => ({
			partial: true,
			current: hashes[1],
			recorded: hashes[0],
			last: { kind: 'station.end', at: END_AT, station: 'implementer' },
			uncommitted: 1,
		}),
	},
	{
		name: 'a later check carrying a hash wins over the station end before it; last is a check, with no station',
		arrange: () => {
			const root = createScratchRepository(SEED)
			write({ root, path: 'src/b.ts', content: 'export const b = 2\n' })
			const hashes: string[] = []
			const first = hashNow({ root, hashes })
			write({ root, path: 'src/b.ts', content: 'export const b = 3\n' })
			const second = hashNow({ root, hashes })

			return {
				timeline: [stationEnd({ stateHash: first }), check({ stateHash: second })],
				worktree: root,
				hashes,
			}
		},
		expected: ({ hashes }) => ({
			partial: false,
			current: hashes[1],
			recorded: hashes[1],
			last: { kind: 'check', at: CHECK_AT },
			uncommitted: 1,
		}),
	},
	{
		name: 'a later throwaway check carrying another hash → skipped: the station end stays the recorded one',
		arrange: () => {
			const root = createScratchRepository(SEED)
			write({ root, path: 'src/b.ts', content: 'export const b = 2\n' })
			const hashes: string[] = []
			const hash = hashNow({ root, hashes })

			return {
				timeline: [
					stationEnd({ stateHash: hash }),
					check({ throwaway: true, stateHash: 'other-hash' }),
				],
				worktree: root,
				hashes,
			}
		},
		expected: ({ hashes }) => ({
			partial: false,
			current: hashes[0],
			recorded: hashes[0],
			last: { kind: 'station.end', at: END_AT, station: 'implementer' },
			uncommitted: 1,
		}),
	},
	{
		name: 'an entry with no hash after one with a hash → the earlier hash stays the recorded one',
		arrange: () => {
			const root = createScratchRepository(SEED)
			const hashes: string[] = []
			const hash = hashNow({ root, hashes })

			return {
				timeline: [stationEnd({ stateHash: hash }), check({})],
				worktree: root,
				hashes,
			}
		},
		expected: ({ hashes }) => ({
			partial: false,
			current: hashes[0],
			recorded: hashes[0],
			last: { kind: 'station.end', at: END_AT, station: 'implementer' },
			uncommitted: 0,
		}),
	},
	{
		name: 'no hash and no change → not partial, last null, uncommitted 0',
		arrange: () => {
			const root = createScratchRepository(SEED)
			const hashes: string[] = []
			hashNow({ root, hashes })

			return { timeline: [stationEnd({})], worktree: root, hashes }
		},
		expected: ({ hashes }) => ({
			partial: false,
			current: hashes[0],
			recorded: null,
			last: null,
			uncommitted: 0,
		}),
	},
	{
		name: 'no hash and only a file under .dialecte/ changed → not partial, nothing counted uncommitted',
		arrange: () => {
			const root = createScratchRepository(SEED)
			write({ root, path: '.dialecte/lots/x/events.jsonl', content: '{}\n' })
			const hashes: string[] = []
			hashNow({ root, hashes })

			return { timeline: [], worktree: root, hashes }
		},
		expected: ({ hashes }) => ({
			partial: false,
			current: hashes[0],
			recorded: null,
			last: null,
			uncommitted: 0,
		}),
	},
	{
		name: 'a hash and a file under .dialecte/ written before it → not partial, the file left out of uncommitted',
		arrange: () => {
			const root = createScratchRepository(SEED)
			write({ root, path: 'src/b.ts', content: 'export const b = 2\n' })
			write({ root, path: '.dialecte/lots/x/events.jsonl', content: '{}\n' })
			const hashes: string[] = []
			const hash = hashNow({ root, hashes })

			return { timeline: [stationEnd({ stateHash: hash })], worktree: root, hashes }
		},
		expected: ({ hashes }) => ({
			partial: false,
			current: hashes[0],
			recorded: hashes[0],
			last: { kind: 'station.end', at: END_AT, station: 'implementer' },
			uncommitted: 1,
		}),
	},
	{
		name: 'no hash and one untracked file → partial',
		arrange: () => {
			const root = createScratchRepository(SEED)
			write({ root, path: 'src/new.ts', content: 'export const n = 1\n' })
			const hashes: string[] = []
			hashNow({ root, hashes })

			return { timeline: [], worktree: root, hashes }
		},
		expected: ({ hashes }) => ({
			partial: true,
			current: hashes[0],
			recorded: null,
			last: null,
			uncommitted: 1,
		}),
	},
]

describe('handedOverOf', () => {
	for (const row of ROWS) {
		it(row.name, () => {
			const arranged = row.arrange()

			expect(handedOverOf({ timeline: arranged.timeline, worktree: arranged.worktree })).toEqual(
				row.expected(arranged),
			)
		})
	}

	it('a missing worktree → unreadable, its why naming the path', () => {
		const missing = join(temporaryFolder('handed-over-missing-'), 'gone')
		expect(handedOverOf({ timeline: [], worktree: missing })).toEqual({
			unreadable: expect.stringContaining(missing),
		})
	})
})
