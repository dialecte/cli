/**
 * The outputs of a skills sync in a scratch repository: a host skills folder's manifest written as the sync writes it,
 * so a reader of production paths can be shown a file the sync owns.
 */
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

import { writeSyncManifest } from '../src/lib/skills/sync-skills.ts'

/** The sync manifest of `folder` (relative to `root`) listing `installed`, written as a sync writes it. */
export function writeManifest(params: { root: string; folder: string; installed: string[] }): void {
	mkdirSync(join(params.root, params.folder), { recursive: true })
	writeSyncManifest({
		folder: join(params.root, params.folder),
		manifest: { installed: params.installed },
	})
}
