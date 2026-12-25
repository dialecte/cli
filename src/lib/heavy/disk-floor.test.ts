/**
 * The disk floor: the bytes free of a folder (real `statfs`, never mocked) and the refusal of a reading under
 * 15 GB, which names the reading, the folder, the floor and the route its caller's text gives.
 */
import { statfsSync } from 'node:fs'
import { join } from 'node:path'

import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { diskFloorRefusalOf, readDiskFree } from './disk-floor.ts'

import { describe, expect, it } from 'vitest'

const GIGABYTE = 1024 ** 3
const FLOOR_BYTES = 15 * GIGABYTE

/** The volume is shared with whatever else runs: two readings may differ by this much. */
const READING_DRIFT_BYTES = 256 * 1024 ** 2

const FOLDER = '/ws/.worktrees'

/** A caller's refusal text: its three readings, and the route it names. */
const TEXT = 'only {free} GB free on {path} (floor {floor} GB); run: dialecte worktree prune'

describe('readDiskFree', () => {
	it('`readDiskFree` of a folder → the bytes free on its volume', () => {
		const folder = temporaryFolder('dialecte-disk-floor-')
		const stats = statfsSync(folder)

		const expected = stats.bavail * stats.bsize

		expect(Math.abs((readDiskFree({ path: folder }) ?? Number.NaN) - expected)).toBeLessThan(
			READING_DRIFT_BYTES,
		)
	})

	it('`readDiskFree` of a folder whose read throws → undefined', () => {
		const missing = join(temporaryFolder('dialecte-disk-floor-'), 'missing')

		expect(readDiskFree({ path: missing })).toBeUndefined()
	})
})

type FloorRow = { title: string; free: number; refusal: string | undefined }

/** The refusal of the text above for a reading of `free` gigabytes. */
function refusalNaming(free: string): string {
	return `only ${free} GB free on ${FOLDER} (floor 15 GB); run: dialecte worktree prune`
}

const FLOOR_ROWS: FloorRow[] = [
	{ title: '14 GB, under the floor', free: 14 * GIGABYTE, refusal: refusalNaming('14.0') },
	{
		title: 'a tenth of a gigabyte under the floor',
		free: FLOOR_BYTES - GIGABYTE / 10,
		refusal: refusalNaming('14.9'),
	},
	{ title: 'nothing free', free: 0, refusal: refusalNaming('0.0') },
	{ title: 'exactly the floor', free: FLOOR_BYTES, refusal: undefined },
	{ title: 'above the floor', free: FLOOR_BYTES + GIGABYTE, refusal: undefined },
]

describe('diskFloorRefusalOf', () => {
	it.each(FLOOR_ROWS)('`diskFloorRefusalOf` $title', ({ free, refusal }) => {
		expect(diskFloorRefusalOf({ free, path: FOLDER, text: TEXT })).toBe(refusal)
	})
})
