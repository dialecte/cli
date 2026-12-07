import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { lotFolderOf } from './lot-folder.ts'
import { readLotStateInput, registryOfLotFolder } from './lot-records.ts'
import { runningEditStart } from './next-station.ts'
import { RUNNING_EDIT_REFUSAL } from './running-edit-refusal.constants.ts'
import { readStationRecords } from './station-records.ts'

import type { OpenStart } from './next-station.types.ts'
import type { LotStateInput } from './store.types.ts'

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
	return openEditLine({ lotFolder, input, template: RUNNING_EDIT_REFUSAL, verb })
}

/** The edit station's start the walk reads as running in the lot (its station records read once); undefined when none. */
export function openEditStart(params: {
	lotFolder: string
	input: LotStateInput
}): OpenStart | undefined {
	const start = runningEditStart(readStationRecords(params).timeline)
	return start === null ? undefined : start
}

/** `template` filled with `verb` and the open edit start of the lot (station, lot, run, at); undefined when none is open. */
export function openEditLine(params: {
	lotFolder: string
	input: LotStateInput
	template: string
	verb: string
}): string | undefined {
	const { input, template, verb } = params
	const start = openEditStart({ lotFolder: params.lotFolder, input })
	if (start === undefined) return undefined
	return fillMessage({
		template,
		values: {
			verb,
			station: start.station,
			lot: input.identity.name,
			run: start.run,
			at: start.at,
		},
	})
}
