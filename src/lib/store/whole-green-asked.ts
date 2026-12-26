import { registryOfLotFolder, readLotStateInput } from './lot-records.ts'
import { readStationNext } from './station-records.ts'

/** Whether the walk of the lot asks a `tdd green` next: its records' files only; false for a lot that does not read. */
export function isWholeGreenAsked(params: { lotFolder: string }): boolean {
	const { lotFolder } = params
	const input = readLotStateInput({ lotFolder, registry: registryOfLotFolder(lotFolder) })
	if (input === undefined) return false
	const next = readStationNext({ lotFolder, input })?.next
	return next?.kind === 'check' && next.check === 'tdd-green'
}
