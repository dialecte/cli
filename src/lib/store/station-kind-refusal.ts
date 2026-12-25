import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { readEvents } from '../events/read-events.ts'
import { listWorkingChanges, computeStateTree } from '../gate-records/state-hash.ts'
import { probeGit, readGit } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readPackageJson } from '../package-json.ts'
import { isPackageTestCode, isProductionPath, readSyncOutputs } from '../tdd/tdd-files.ts'
import {
	FREE_FILE_PATTERN,
	STATION_FILE_KIND_WORDS,
	STATION_KIND_LINES,
	STATION_START_KINDS,
} from './station-kind-refusal.constants.ts'
import { STORE_FILES } from './store.constants.ts'

import type { PackageJson } from '../package-json.types.ts'
import type { SyncOutputs } from '../tdd/tdd.types.ts'
import type { StationFileKind } from './station-kind-refusal.types.ts'
import type { LotIdentity } from './store.types.ts'

/**
 * The refusal lines of a start of `station` while files of its kinds changed since the last end; undefined when none, or
 * when the last end's tree is pruned. Throws when a git read of the worktree fails.
 */
export function stationKindRefusal(params: {
	identity: LotIdentity
	station: string
	lotFolder: string
	verb: string
}): string[] | undefined {
	const { identity, station, lotFolder, verb } = params
	if (!Object.hasOwn(STATION_START_KINDS, station)) return undefined
	const { worktree } = identity
	if (worktree === null) return undefined
	const ends = readEvents({ file: join(lotFolder, STORE_FILES.events) }).events.filter(
		(event) => event.kind === 'station.end',
	)
	const anchor = ends[ends.length - 1]
	if (anchor === undefined || typeof anchor.stateTree !== 'string') return undefined
	const tree = anchor.stateTree
	// `cat-file -e` exits 1 for an object git does not hold: a pruned end tree leaves nothing to compare
	const held = probeGit({ root: worktree, args: ['cat-file', '-e', tree], noExit: [1] })
	if ('no' in held) return undefined
	if ('failed' in held)
		throw new Error(
			fillMessage({
				template: STATION_KIND_LINES.unread,
				values: { verb, lot: identity.name, read: held.read },
			}),
		)
	const files = driftedFromEnd({ root: worktree, tree })
	const packageJson = readPackageJson(worktree)
	const syncOutputs = readSyncOutputs(worktree)
	const listed = files.flatMap(function listedOf(file) {
		const kind = kindOf({ root: worktree, file, station, packageJson, syncOutputs })
		return kind === undefined ? [] : [{ kind, file }]
	})
	if (listed.length === 0) return undefined
	const values = { verb, station, lot: identity.name }
	return [
		fillMessage({
			template: STATION_KIND_LINES.head,
			values: { ...values, run: String(anchor.run), at: String(anchor.at) },
		}),
		...listed.map((each) =>
			fillMessage({
				template: STATION_KIND_LINES.file,
				values: { kind: STATION_FILE_KIND_WORDS[each.kind], file: each.file },
			}),
		),
		fillMessage({ template: STATION_KIND_LINES.route, values: { station, tree } }),
	]
}

/** The uncommitted files, still on disk, that differ between the tree of the last end and the tree now; sorted. */
export function driftedFromEnd(params: { root: string; tree: string }): string[] {
	const { root, tree } = params
	const now = computeStateTree(root)
	const uncommitted = new Set(listWorkingChanges(root))
	const differing = readGit({
		root,
		args: ['diff-tree', '-r', '-z', '--name-only', '--no-renames', tree, now],
	})
		.split('\0')
		.filter(Boolean)
	return [...new Set(differing)]
		.filter((file) => uncommitted.has(file) && existsSync(join(root, file)))
		.sort()
}

/** The first kind of the station's kinds the file is of; undefined when it is of none. */
function kindOf(params: {
	root: string
	file: string
	station: string
	packageJson: PackageJson
	syncOutputs: SyncOutputs
}): StationFileKind | undefined {
	const { root, file, packageJson, syncOutputs } = params
	return STATION_START_KINDS[params.station]?.find(function isOfKind(kind) {
		return kind === 'test'
			? isPackageTestCode({ root, file, packageJson })
			: isProductionPath({ root, file, packageJson, syncOutputs }) && !FREE_FILE_PATTERN.test(file)
	})
}
