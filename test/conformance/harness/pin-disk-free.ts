/**
 * Preloaded (`--import`) into every node process of a world: `statfs` reports a fixed free disk, so that what a
 * lot does there does not depend on how full the machine's volume is.
 */
import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'

import { PINNED_FREE_BYTES } from './create-world.constants.ts'

const readStats = fs.statfsSync

/** The volume's own figures, but for the blocks available: as many as make the pinned free disk. */
function readPinnedStats(path: fs.PathLike): fs.StatsFs {
	const stats = readStats(path)
	return Object.assign(stats, { bavail: PINNED_FREE_BYTES / stats.bsize })
}

fs.statfsSync = readPinnedStats as typeof fs.statfsSync
syncBuiltinESMExports()
