/** Rewrites the `stateTree` of a lot's last `station.end`, the whole `events.jsonl` at once: the Given of the unread-anchor cases. */
import { readFileSync, writeFileSync } from 'node:fs'

import type { StationLot } from './lot-station-workspace.types.ts'

/** The lot's events file written whole again, its last `station.end` carrying `tree` as `stateTree`; throws when it holds no end. */
export function stampLastEndTree(params: {
	lot: Pick<StationLot, 'eventsFile'>
	tree: string
}): void {
	const { lot, tree } = params
	const lines = readFileSync(lot.eventsFile, 'utf8')
		.split('\n')
		.filter((line) => line.trim() !== '')
	const index = lines.map((line) => JSON.parse(line).kind).lastIndexOf('station.end')
	if (index === -1) throw new Error(`no station.end in ${lot.eventsFile}`)
	lines[index] = JSON.stringify({ ...JSON.parse(lines[index]), stateTree: tree })
	writeFileSync(lot.eventsFile, `${lines.join('\n')}\n`)
}
