/** The disk floor: the bytes free of a folder's volume, and the refusal of a reading under the floor. */
import { statfsSync } from 'node:fs'

import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { DISK_FLOOR_GIGABYTES } from './disk-floor.constants.ts'
import { GIGABYTE, READING_DECIMALS } from './machine-load.constants.ts'

/** The bytes free on the volume of `path`; undefined when it cannot be read. */
export function readDiskFree(params: { path: string }): number | undefined {
	try {
		const { bavail, bsize } = statfsSync(params.path)
		return bavail * bsize
	} catch {
		return undefined
	}
}

/** The refusal `text` filled with the reading, the folder and the floor; undefined at or above the floor. */
export function diskFloorRefusalOf(params: {
	free: number
	path: string
	text: string
}): string | undefined {
	const { free, path, text } = params
	if (free >= DISK_FLOOR_GIGABYTES * GIGABYTE) return undefined
	return fillMessage({
		template: text,
		values: {
			free: (free / GIGABYTE).toFixed(READING_DECIMALS),
			path,
			floor: String(DISK_FLOOR_GIGABYTES),
		},
	})
}

/** The reading a start takes instead of the volume's, once pinned; only the suite's setup pins one. */
let pinnedFree: number | undefined

/** Pins the reading a start takes when no seam gives one (the suite's setup). */
export function setDefaultDiskFree(params: { free: number }): void {
	pinnedFree = params.free
}

/** The reading a start takes when no seam gives one: the pinned one, else the volume's. */
export function readStartDiskFree(params: { path: string }): number | undefined {
	return pinnedFree ?? readDiskFree(params)
}
