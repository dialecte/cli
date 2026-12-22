import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { scratchRoot } from './scratch-root.ts'
import { SCRATCH_FOLDER_LEFT, SCRATCH_MARKER_FILE } from './scratch.constants.ts'

import type { ScratchContext, ScratchMarker } from './scratch.types.ts'

/**
 * A new folder under the scratch root (made when missing), named `<purpose><random>`, holding `scratch.json` with
 * this process's pid, the time it was made and the command line: what `worktree prune` and `health` read. A folder
 * whose marker cannot be written is removed before the error is rethrown; when the removal throws too, both errors are
 * thrown together (an `AggregateError`, the marker error first).
 */
export function makeScratchFolder(params: { purpose: string } & ScratchContext): string {
	const root = params.root ?? scratchRoot({ env: params.env, cwd: params.cwd })
	mkdirSync(root, { recursive: true })
	const folder = mkdtempSync(join(root, params.purpose))
	try {
		writeScratchMarker(folder)
	} catch (error) {
		// the caller never holds the path of a folder whose marker failed: remove it here, then rethrow
		removeAfterMarkerFault({ folder, markerError: error })
		throw error
	}
	return folder
}

/** Removes the folder whose marker failed; a removal that throws too is thrown with the marker error. */
function removeAfterMarkerFault(params: { folder: string; markerError: unknown }): void {
	const { folder, markerError } = params
	try {
		rmSync(folder, { recursive: true, force: true })
	} catch (removeError) {
		throw new AggregateError(
			[markerError, removeError],
			SCRATCH_FOLDER_LEFT.replace('{folder}', folder),
		)
	}
}

/** Writes the folder's `scratch.json`: this process's pid, the time now and the command line. */
export function writeScratchMarker(folder: string): void {
	const marker: ScratchMarker = {
		pid: process.pid,
		startedAt: new Date().toISOString(),
		command: process.argv.slice(1).join(' '),
	}
	writeFileSync(join(folder, SCRATCH_MARKER_FILE), `${JSON.stringify(marker)}\n`)
}
