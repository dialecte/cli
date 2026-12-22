/**
 * The records by tree, shared by every worktree of a repository: `<git-common-dir>/dialecte-checks/<tree>.json`
 * holds every record of that tree, the newest one kept per mode and key.
 */
import { mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { isGreenRecord, isSameKey, readStoredRecords } from './check-records.ts'
import { CHECK_STORE_FOLDER } from './gate-records.constants.ts'
import { resolveGateStore } from './gate-sequence.ts'

import type { CheckKey, GateRecord, GateRecordMode } from './gate-records.types.ts'
import type { HeldGateSequence } from './gate-sequence.types.ts'

// the pure readers live in check-records.ts (no git process); re-exported for the importers of this module
export { isGreenRecord, isSameKey, originOfRecord, readStoredRecords } from './check-records.ts'

/**
 * Stores `record` under `record.key.tree` in the held sequence's store; a record without key has no tree to go under
 * and is not stored. Every write runs under the store's sequence hold, so two writers of one store never interleave.
 */
export function storeCheckRecord(params: { held: HeldGateSequence; record: GateRecord }): void {
	const { record } = params
	const { key } = record
	if (!key) return
	const folder = join(params.held.store.commonDir, CHECK_STORE_FOLDER)
	const path = join(folder, `${key.tree}.json`)
	const kept = readStoredRecords({ folder, tree: key.tree })
	if (isSupersededBy({ kept, record, key })) return
	mkdirSync(folder, { recursive: true })
	const records = [
		...kept.filter((stored) => !isSameCheck({ record: stored, mode: record.mode, key })),
		record,
	]
	// written aside, then renamed: a reader in another worktree never sees half a file
	const written = `${path}.${process.pid}.tmp`
	writeFileSync(written, `${JSON.stringify(records, null, 2)}\n`)
	renameSync(written, path)
}

/** A record of the same check as `record` is stored and newer. */
function isSupersededBy(params: {
	kept: GateRecord[]
	record: GateRecord
	key: CheckKey
}): boolean {
	const { record, key } = params
	return params.kept.some(
		(stored) => isSameCheck({ record: stored, mode: record.mode, key }) && stored.at > record.at,
	)
}

/** Every record of `tree`, any worktree of the repository. */
export function readTreeRecords(params: {
	root: string
	tree: string
	/** The absolute git common dir whose store to read instead of the repository's own. */
	checkStore?: string
}): GateRecord[] {
	return readStoredRecords({ folder: storeFolderOf(params), tree: params.tree })
}

/** The newest green record of `mode` whose key equals `key` field by field. */
export function findReusableRecord(params: {
	root: string
	mode: GateRecordMode
	key: CheckKey
	/** The absolute git common dir whose store to read instead of the repository's own. */
	checkStore?: string
}): GateRecord | undefined {
	return readTreeRecords({
		root: params.root,
		tree: params.key.tree,
		checkStore: params.checkStore,
	})
		.filter((record) => isSameCheck({ record, mode: params.mode, key: params.key }))
		.filter(isGreenRecord)
		.sort((first, second) => second.at.localeCompare(first.at))[0]
}

function isSameCheck(params: { record: GateRecord; mode: GateRecordMode; key: CheckKey }): boolean {
	return (
		params.record.mode === params.mode && isSameKey({ key: params.key, other: params.record.key })
	)
}

/**
 * The store's folder: in the git common dir of the repository `root` is in, or in the git common dir `checkStore` when
 * one is given (a rehearsal clone's hook reads and writes the store of the repository it cloned).
 */
function storeFolderOf(params: { root: string; checkStore?: string }): string {
	const store = resolveGateStore({ ...params, lotWorktree: false })
	// a store is refused only in a lot's own worktree, which a reader never claims
	if ('refused' in store) throw new Error(store.refused)
	return join(store.commonDir, CHECK_STORE_FOLDER)
}
