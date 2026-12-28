/** The claude skills folder's manifest records what sync owns outside the skills: the station agents. */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { MANIFEST_FILE } from '../skills/sync-skills.constants.ts'
import { readSyncManifest, writeSyncManifest } from '../skills/sync-skills.ts'

/**
 * Sets (or clears, with `undefined` or an empty list) the fields of the manifest in `folder`, the rest of it as
 * it is. A folder without a manifest is left alone: nothing was synced there, so nothing is owned.
 */
export function updateStationManifest(params: {
	folder: string
	patch: { stationAgents?: string[] | undefined }
}): void {
	const { folder, patch } = params
	if (!existsSync(join(folder, MANIFEST_FILE))) return
	const manifest = readSyncManifest(folder)
	const { stationAgents, ...rest } = manifest
	writeSyncManifest({
		folder,
		manifest: {
			...rest,
			stationAgents: 'stationAgents' in patch ? patch.stationAgents : stationAgents,
		},
	})
}
