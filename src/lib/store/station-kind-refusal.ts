import { basename } from 'node:path'

import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { snapshotRounds } from '../review-rounds/round-names.ts'
import { STATIONS } from '../stations/station-agents.constants.ts'
import { lotFolderOf } from './lot-folder.ts'
import { ROUND_STATIONS, STEP_STATIONS } from './next-station.constants.ts'
import { readDrift } from './read-drift.ts'
import {
	KIND_ORDER,
	STATION_FILE_KIND_WORDS,
	STATION_KIND_LINES,
	STATIONS_SEPARATOR,
	TREE_BOOK_LINES,
	WRITERS_SEPARATOR,
} from './station-kind-refusal.constants.ts'

import type { StationCheck } from './station-check.types.ts'
import type { FilesDrift, ListedFile, StationFileKind } from './station-kind-refusal.types.ts'
import type { LotIdentity } from './store.types.ts'

/**
 * The check of a start of `station`: `edited` while files of the kinds it writes changed since the last end, or while
 * other files did (the tree books); `unchecked` when that could not be told; `unread` when the declaration cannot be
 * read. Throws when another read it needs fails.
 */
export function stationKindRefusal(params: {
	identity: LotIdentity
	station: string
	lotFolder: string
	verb: string
}): StationCheck {
	const { identity, station, lotFolder, verb } = params
	const { worktree } = identity
	if (worktree === null) return { kind: 'clear' }
	const drift = readDrift({ worktree, lotFolder })
	if (drift === undefined) return { kind: 'clear' }
	if ('unchecked' in drift) return { kind: 'unchecked', reason: drift.unchecked }
	const values = { verb, station, lot: identity.name }
	if ('unread' in drift)
		return unreadCheckOf({ template: TREE_BOOK_LINES.startUnread, values, problem: drift.unread })
	if (drift.midMerge)
		return {
			kind: 'edited',
			lines: [fillMessage({ template: TREE_BOOK_LINES.startMidMerge, values })],
		}
	const own = writesOf(station)
	const ownsAll = own.length > 0 && drift.listed.every((each) => own.includes(each.kind))
	const lines = ownsAll
		? ownKindLines({ drift, station, values })
		: treeBookLines({
				drift,
				lotFolder,
				values,
				head: TREE_BOOK_LINES.startHead,
				again: TREE_BOOK_LINES.startAgain,
			})
	return { kind: 'edited', lines }
}

/**
 * The tree-book check of `lot snapshot --round <round>` of a store lot, a damaged one too; `clear` when nothing is
 * listed, or when `folder` is no store lot; `unread` when the declaration cannot be read. Throws when another read it
 * needs fails.
 */
export function snapshotTreeRefusal(params: {
	folder: string
	root: string
	round: number
	verb: string
}): StationCheck {
	const { folder, root, round, verb } = params
	const lotFolder = lotFolderOf({ folder })
	if (lotFolder === undefined) return { kind: 'clear' }
	const drift = readDrift({ worktree: root, lotFolder })
	if (drift === undefined) return { kind: 'clear' }
	if ('unchecked' in drift) return { kind: 'unchecked', reason: drift.unchecked }
	// the identity of a store lot names it as its folder does
	const values = { verb, round: String(round), lot: basename(lotFolder) }
	if ('unread' in drift) {
		const template = TREE_BOOK_LINES.snapshotUnread
		return unreadCheckOf({ template, values, problem: drift.unread })
	}
	if (drift.midMerge)
		return {
			kind: 'edited',
			lines: [fillMessage({ template: TREE_BOOK_LINES.snapshotMidMerge, values })],
		}
	const lines = treeBookLines({
		drift,
		lotFolder,
		values,
		head: TREE_BOOK_LINES.snapshotHead,
		again: TREE_BOOK_LINES.snapshotAgain,
	})
	return { kind: 'edited', lines }
}

/** The refusal over an unread declaration: what is refused, then the reader's own text. */
function unreadCheckOf(params: {
	template: string
	values: Record<string, string>
	problem: string
}): StationCheck {
	const { template, values, problem } = params
	return {
		kind: 'unread',
		lines: [fillMessage({ template, values: { ...values, problem } })],
	}
}

/** The own-kind lines: the station writes every listed kind, so it makes the change inside itself. */
function ownKindLines(params: {
	drift: FilesDrift
	station: string
	values: Record<string, string>
}): string[] {
	const { drift, station, values } = params
	return [
		fillMessage({
			template: STATION_KIND_LINES.head,
			values: { ...values, run: String(drift.run), at: String(drift.at) },
		}),
		...fileLines(drift.listed),
		fillMessage({ template: STATION_KIND_LINES.route, values: { station, tree: drift.tree } }),
	]
}

/** The tree-book lines: the files, the route to undo them, and the station that writes each listed kind. */
function treeBookLines(params: {
	drift: FilesDrift
	lotFolder: string
	values: Record<string, string>
	head: string
	again: string
}): string[] {
	const { drift, lotFolder, values, head, again } = params
	const rounds = snapshotRounds(lotFolder).length > 0
	const kept = KIND_ORDER.filter((kind) => drift.listed.some((each) => each.kind === kind)).map(
		function keptOf(kind) {
			const stations = writersOf({ kind, rounds })
			const kindWord = STATION_FILE_KIND_WORDS[kind]
			return stations.length === 0
				? fillMessage({ template: TREE_BOOK_LINES.noWriter, values: { kind: kindWord } })
				: fillMessage({
						template: TREE_BOOK_LINES.writer,
						values: { kind: kindWord, stations: stations.join(STATIONS_SEPARATOR) },
					})
		},
	)
	return [
		fillMessage({
			template: head,
			values: { ...values, run: String(drift.run), at: String(drift.at) },
		}),
		...fileLines(drift.listed),
		fillMessage({
			template: TREE_BOOK_LINES.route,
			values: { tree: drift.tree, again },
		}),
		fillMessage({
			template: TREE_BOOK_LINES.keep,
			values: { writers: kept.join(WRITERS_SEPARATOR) },
		}),
	]
}

/** One line per listed file. */
function fileLines(listed: ListedFile[]): string[] {
	return listed.map((each) =>
		fillMessage({
			template: STATION_KIND_LINES.file,
			values: { kind: STATION_FILE_KIND_WORDS[each.kind], file: each.file },
		}),
	)
}

/** The stations of the lot's phase (step stations before the first snapshot, round stations after) whose definition writes the kind. */
function writersOf(params: { kind: StationFileKind; rounds: boolean }): string[] {
	const phase: readonly string[] = params.rounds ? ROUND_STATIONS : STEP_STATIONS
	return phase.filter((name) => writesOf(name).includes(params.kind))
}

/** The kinds the station's definition writes; none for a station with no definition. */
function writesOf(station: string): readonly StationFileKind[] {
	return (
		STATIONS.find(function isStation(definition) {
			return definition.name === station
		})?.writes ?? []
	)
}
