import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { lotFolderOf } from './lot-folder.ts'
import { readLotStateInput, registryOfLotFolder } from './lot-records.ts'
import { runningEditStart } from './next-station.ts'
import { RUNNING_EDIT_REFUSAL } from './running-edit-refusal.constants.ts'
import { readStationRecords } from './station-records.ts'

/**
 * The refusal line of `verb` when `folder` is a store lot with an edit station open (the walk's running start),
 * naming it and its end command; undefined for any other folder or a lot with none open.
 */
export function runningEditRefusal(params: { folder: string; verb: string }): string | undefined {
	const { folder, verb } = params
	const lotFolder = lotFolderOf({ folder })
	if (lotFolder === undefined) return undefined
	const input = readLotStateInput({ lotFolder, registry: registryOfLotFolder(lotFolder) })
	if (input === undefined) return undefined
	const start = runningEditStart(readStationRecords({ lotFolder, input }).timeline)
	if (start === null) return undefined
	return fillMessage({
		template: RUNNING_EDIT_REFUSAL,
		values: {
			verb,
			station: start.station,
			lot: input.identity.name,
			run: start.run,
			at: start.at,
		},
	})
}
