import { lstatSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { stateFolder } from '../../../lib/store/state-folder.ts'
import { isRecord } from '../../is-record.ts'
import { stationRefusalOf } from '../station/station-refusal.ts'
import { RELAY_FOLDER_MODE, RELAY_FOLDER_SEGMENTS } from './relay.constants.ts'

import type { StateFolderLocation } from '../../../lib/store/store.types.ts'
import type { StationRunRefusal } from '../station/station-run.types.ts'
import type { RelayAddress } from './relay.types.ts'

/** The refusal of an unsafe folder: its path and why. */
function unsafeOf(params: { path: string; why: string }): StationRunRefusal {
	return stationRefusalOf({ refusal: 'relay-folder-unsafe', values: params })
}

/** The code of a failed file system call, or undefined. */
function codeOf(error: unknown): string | undefined {
	return isRecord(error) && typeof error.code === 'string' ? error.code : undefined
}

/**
 * What a refusal tells of a caught value: the error's code, else its name; never its message, which can quote what
 * was read.
 */
export function errorCodeOrNameOf(error: unknown): string {
	return codeOf(error) ?? (error instanceof Error ? error.name : 'unknown error')
}

/**
 * The owner-only relay folder under the state home, made when it is missing (mode 0700, an existing one kept), or
 * the refusal naming why it is not the user's alone: a link, another owner, or a mode open to group or others.
 */
export function relayFolderOf(params: {
	stateHome: StateFolderLocation
	uid?: number
}): { path: string } | StationRunRefusal {
	const path = join(stateFolder(params.stateHome), ...RELAY_FOLDER_SEGMENTS)
	try {
		mkdirSync(dirname(path), { recursive: true })
		mkdirSync(path, { mode: RELAY_FOLDER_MODE })
	} catch (error) {
		if (codeOf(error) !== 'EEXIST') return unsafeOf({ path, why: errorCodeOrNameOf(error) })
	}
	const found = lstatSync(path)
	if (found.isSymbolicLink()) return unsafeOf({ path, why: 'a link' })
	if (!found.isDirectory()) return unsafeOf({ path, why: 'not a folder' })
	const uid = params.uid ?? process.getuid?.()
	if (uid !== undefined && found.uid !== uid) {
		return unsafeOf({ path, why: `owned by uid ${found.uid}` })
	}
	if ((found.mode & 0o077) !== 0) {
		return unsafeOf({ path, why: `mode ${(found.mode & 0o777).toString(8)}` })
	}
	return { path }
}

/**
 * What is at the address before the run listens: nothing is fine, a socket is stale (the session lock is ours) and
 * unlinked, anything else refuses `relay-folder-unsafe`.
 */
export function relayEntryClearedOf(params: {
	address: RelayAddress
}): StationRunRefusal | undefined {
	const { path } = params.address
	const folder = dirname(path)
	try {
		const found = lstatSync(path)
		if (!found.isSocket()) return unsafeOf({ path: folder, why: `${path} is not a socket` })
		rmSync(path)
		return undefined
	} catch (error) {
		if (codeOf(error) === 'ENOENT') return undefined
		return unsafeOf({ path: folder, why: errorCodeOrNameOf(error) })
	}
}

/** Unlinks the socket at the address; nothing when it is gone. */
export function relaySocketRemovedOf(params: { address: RelayAddress }): void {
	rmSync(params.address.path, { force: true })
}
