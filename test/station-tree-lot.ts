/** A station lot whose worktree is a real git repository with committed files: the Given of the tree-book cases. */
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { runRecordVerb } from '../src/commands/record.ts'
import { fillMessage } from '../src/lib/knowledge/standard/fill-message.ts'
import { createStationLot, recordWalkUpTo, station } from './lot-station-workspace.ts'
import { addWorktreeFolder, linkLot } from './lot-stores.ts'
import { judgingStation } from './runner-attestation.ts'
import { git, writeFiles } from './scratch-repository.ts'
import { playMoves, setIdentityEffort, writeLotBrief } from './station-records-workspace.ts'
import {
	STATION_TREE_ANCHOR_STATION,
	STATION_TREE_BOOK_LINES,
	STATION_TREE_COMMIT_MESSAGE,
	STATION_TREE_COMMITTED_FILES,
	STATION_TREE_FILE_LINE,
	STATION_TREE_KIND_ORDER,
	STATION_TREE_KIND_WORDS,
	STATION_TREE_OWN_LINES,
	STATION_TREE_SNAPSHOT_AT,
	STATION_TREE_SNAPSHOT_VERB,
	STATION_TREE_STATIONS_SEPARATOR,
	STATION_TREE_VERB,
	STATION_TREE_WRITERS_SEPARATOR,
} from './station-tree-lot.constants.ts'

import type { CommandResult } from '../src/lib/command-result.types.ts'
import type { AnchorVerdict } from './frozen-edit-lot.types.ts'
import type { StationLot } from './lot-station-workspace.types.ts'
import type { KeptWriters, ListedFile, RawEventLine } from './station-tree-lot.types.ts'

/** A working lot whose worktree is the workspace's repository, with the committed files of the constants on top of its first commit. */
export function createStationTreeLot(): StationLot {
	const lot = createStationLot({ repositoryIsWorktree: true })
	writeFiles({ root: lot.worktree, files: { ...STATION_TREE_COMMITTED_FILES } })
	git({ root: lot.worktree, args: ['add', '-A'] })
	git({ root: lot.worktree, args: ['commit', '-q', '-m', STATION_TREE_COMMIT_MESSAGE] })
	return lot
}

/** A lot whose worktree is a linked git worktree of the workspace's repository, holding the committed files. */
export function createLinkedTreeLot(): StationLot {
	const lot = createStationLot()
	writeFiles({ root: lot.workspace.repository, files: { ...STATION_TREE_COMMITTED_FILES } })
	git({ root: lot.workspace.repository, args: ['add', '-A'] })
	git({ root: lot.workspace.repository, args: ['commit', '-q', '-m', STATION_TREE_COMMIT_MESSAGE] })
	addWorktreeFolder({ workspace: lot.workspace, folderName: lot.name })
	linkLot({ worktree: lot.worktree, lotFolder: lot.lotFolder })
	return lot
}

/** A test-reviewer start and end from the linked worktree, as the runner, after the walk's records before it: the anchor end. */
export function anchorEndInLinked(params: { lot: StationLot }): void {
	recordWalkUpTo({ lot: params.lot, station: STATION_TREE_ANCHOR_STATION, step: 1 })
	const started = judgingStation({
		lot: params.lot,
		words: ['start', STATION_TREE_ANCHOR_STATION, '--step', '1'],
		cwd: params.lot.worktree,
	})
	const run = /--run (\S+)/.exec(started.output)?.[1]
	if (run === undefined) throw new Error(`no run in the start answer: ${started.output}`)
	const ended = judgingStation({
		lot: params.lot,
		words: ['end', STATION_TREE_ANCHOR_STATION, '--run', run, '--verdict', 'approve'],
		cwd: params.lot.worktree,
	})
	if (ended.exitCode !== 0) throw new Error(`the anchor end failed: ${ended.output}`)
}

/** `lot snapshot <lot folder> --round <round>` from the lot's main checkout. */
export function snapshotLot(params: {
	lot: StationLot
	round: number
	extra?: string[]
}): CommandResult {
	return runRecordVerb({
		verb: 'snapshot',
		cwd: params.lot.cwd,
		argv: [params.lot.lotFolder, '--round', String(params.round), ...(params.extra ?? [])],
		now: STATION_TREE_SNAPSHOT_AT,
	})
}

/** Runs a start and its end of the anchor station through the verb, as the runner (`judgingStation`); the run they share. */
export function recordAnchorEnd(params: { lot: StationLot }): string {
	return recordAnchorEndOf({ lot: params.lot, verdict: 'approve' })
}

/** The same start and end with the end's verdict given: `approve` hands the step to the implementer, `back` to the test writer. */
export function recordAnchorEndOf(params: { lot: StationLot; verdict: AnchorVerdict }): string {
	const { lot } = params
	const started = judgingStation({
		lot,
		words: ['start', STATION_TREE_ANCHOR_STATION, '--step', '1'],
	})
	const run = /--run (\S+)/.exec(started.output)?.[1]
	if (run === undefined) throw new Error(`no run in the start answer: ${started.output}`)
	const ended = judgingStation({
		lot,
		words: ['end', STATION_TREE_ANCHOR_STATION, '--run', run, '--verdict', params.verdict],
	})
	if (ended.exitCode !== 0) throw new Error(`the anchor end failed: ${ended.output}`)
	return run
}

/** The lines of the lot's `events.jsonl`, parsed with no reader in between. */
export function rawEventLines(params: { lot: StationLot }): RawEventLine[] {
	return readFileSync(params.lot.eventsFile, 'utf8')
		.split('\n')
		.filter((line) => line.trim() !== '')
		.map((line) => JSON.parse(line) as RawEventLine)
}

/** The raw `station.end` lines of the lot, in file order. */
export function rawEndLines(params: { lot: StationLot }): RawEventLine[] {
	return rawEventLines(params).filter((line) => line.kind === 'station.end')
}

/** Writes `text` to `file` of the lot's worktree, replacing what is there. */
export function overwrite(params: { lot: StationLot; file: string; text: string }): void {
	writeFileSync(join(params.lot.worktree, params.file), params.text)
}

/** The refusal lines the verb prints when `files` are listed: the head of the last end, each file, the route. */
export function refusalLines(params: {
	lot: StationLot
	station: string
	files: ListedFile[]
}): string[] {
	const { lot, files } = params
	const [end] = rawEndLines({ lot }).slice(-1)
	const values = { verb: STATION_TREE_VERB, station: params.station, lot: lot.name }
	return [
		fillMessage({
			template: STATION_TREE_OWN_LINES.head,
			values: { ...values, run: String(end?.run), at: String(end?.at) },
		}),
		...files.map((each) =>
			fillMessage({
				template: STATION_TREE_FILE_LINE,
				values: { kind: STATION_TREE_KIND_WORDS[each.kind], file: each.file },
			}),
		),
		fillMessage({
			template: STATION_TREE_OWN_LINES.route,
			values: { station: params.station, tree: String(end?.stateTree) },
		}),
	]
}

/** A lot with a one-step brief at effort medium, whose worktree is a git repository. */
export function createBriefTreeLot(): StationLot {
	const lot = createStationTreeLot()
	setIdentityEffort({ lot, level: 'medium' })
	writeLotBrief({ lot, stepCount: 1 })
	return lot
}

/**
 * A reviewer run of round 1 through the verb that asks a fix, after the walk's records before it and snapshot 1: the
 * anchor end of the fixer rows.
 */
export function reviewerRoundOne(params: { lot: StationLot }): void {
	const { lot } = params
	recordWalkUpTo({ lot, station: 'reviewer', round: 1 })
	playMoves({ lot, moves: [{ snapshot: 1 }] })
	const started = judgingStation({ lot, words: ['start', 'reviewer', '--round', '1'] })
	const run = /--run (\S+)/.exec(started.output)?.[1]
	if (run === undefined) throw new Error(`no run in the start answer: ${started.output}`)
	const ended = judgingStation({
		lot,
		words: ['end', 'reviewer', '--run', run, '--verdict', 'fix-then-repass'],
	})
	if (ended.exitCode !== 0) throw new Error(`the reviewer end failed: ${ended.output}`)
}

/**
 * The tree-book refusal lines the verb prints: the head of the last end, each file, the route, and the keep line naming
 * the stations that write each kind (`writers`, named in the order of `STATION_TREE_KIND_ORDER`). A start names its
 * `station`; a snapshot names its `snapshotRound` instead.
 */
export function treeBookLines(
	params: {
		lot: StationLot
		files: ListedFile[]
		writers: KeptWriters
	} & ({ station: string; snapshotRound?: never } | { snapshotRound: number; station?: never }),
): string[] {
	const { lot, files, writers } = params
	const [end] = rawEndLines({ lot }).slice(-1)
	const snapshot = params.snapshotRound !== undefined
	const values: Record<string, string> =
		params.snapshotRound === undefined
			? { verb: STATION_TREE_VERB, station: params.station, lot: lot.name }
			: { verb: STATION_TREE_SNAPSHOT_VERB, round: String(params.snapshotRound), lot: lot.name }
	const kept = STATION_TREE_KIND_ORDER.filter((kind) => writers[kind] !== undefined).map((kind) => {
		const stations = writers[kind] ?? []
		const kindWord = STATION_TREE_KIND_WORDS[kind]
		return stations.length === 0
			? fillMessage({ template: STATION_TREE_BOOK_LINES.noWriter, values: { kind: kindWord } })
			: fillMessage({
					template: STATION_TREE_BOOK_LINES.writer,
					values: { kind: kindWord, stations: stations.join(STATION_TREE_STATIONS_SEPARATOR) },
				})
	})
	return [
		fillMessage({
			template: snapshot ? STATION_TREE_BOOK_LINES.snapshotHead : STATION_TREE_BOOK_LINES.startHead,
			values: { ...values, run: String(end?.run), at: String(end?.at) },
		}),
		...files.map((each) =>
			fillMessage({
				template: STATION_TREE_FILE_LINE,
				values: { kind: STATION_TREE_KIND_WORDS[each.kind], file: each.file },
			}),
		),
		fillMessage({
			template: snapshot ? STATION_TREE_BOOK_LINES.snapshotRoute : STATION_TREE_BOOK_LINES.route,
			values: { tree: String(end?.stateTree) },
		}),
		fillMessage({
			template: STATION_TREE_BOOK_LINES.keep,
			values: { writers: kept.join(STATION_TREE_WRITERS_SEPARATOR) },
		}),
	]
}

/** The one line the verb prints while a merge or a rebase is in progress in the worktree. */
export function midMergeLine(params: { lot: StationLot; station: string }): string {
	return fillMessage({
		template: STATION_TREE_BOOK_LINES.startMidMerge,
		values: { verb: STATION_TREE_VERB, station: params.station, lot: params.lot.name },
	})
}

/** The one line `lot snapshot` prints while a merge or a rebase is in progress in the worktree. */
export function snapshotMidMergeLine(params: { lot: StationLot; round: number }): string {
	return fillMessage({
		template: STATION_TREE_BOOK_LINES.snapshotMidMerge,
		values: {
			verb: STATION_TREE_SNAPSHOT_VERB,
			round: String(params.round),
			lot: params.lot.name,
		},
	})
}

/** A test-writer run of step 1 through the verb, between the walk's records before and after it: the last end with a tree. */
export function recordTestWriterEnd(params: { lot: StationLot }): void {
	const { lot } = params
	recordWalkUpTo({ lot, station: 'test-writer', step: 1 })
	const started = station(lot, ['start', 'test-writer', '--step', '1'])
	const run = /--run (\S+)/.exec(started.output)?.[1]
	if (run === undefined) throw new Error(`no run in the start answer: ${started.output}`)
	const ended = station(lot, ['end', 'test-writer', '--run', run])
	if (ended.exitCode !== 0) throw new Error(`the test-writer end failed: ${ended.output}`)
	recordWalkUpTo({ lot, station: 'test-reviewer', step: 1 })
}

/** A branch cut from the lot's branch holding one commit that writes `text` to `file`; the lot's branch is checked out again. */
export function commitOnBranch(params: {
	lot: StationLot
	branch: string
	file: string
	text: string
}): void {
	const { lot, branch } = params
	const root = lot.worktree
	const current = git({ root, args: ['rev-parse', '--abbrev-ref', 'HEAD'] }).trim()
	git({ root, args: ['checkout', '-q', '-b', branch] })
	overwrite({ lot, file: params.file, text: params.text })
	git({ root, args: ['add', params.file] })
	git({ root, args: ['commit', '-q', '-m', `${branch}: ${params.file}`] })
	git({ root, args: ['checkout', '-q', current] })
}

/** Rebases the lot's branch onto `branch`, leaving the rebase stopped on its conflict: the status is ignored (a stop exits 1). */
export function stopRebaseOnConflict(params: { lot: StationLot; branch: string }): void {
	spawnSync('git', ['rebase', params.branch], { cwd: params.lot.worktree, encoding: 'utf8' })
}

/**
 * A start and an end of `station` through the verb, after the walk's records before it: the last end with a tree. A
 * review ends with `verdict`; the walk's records after it are the case's to add.
 */
export function recordVerbEnd(params: {
	lot: StationLot
	station: string
	step?: number
	round?: number
	verdict?: string
}): void {
	const { lot } = params
	recordWalkUpTo({ lot, station: params.station, step: params.step, round: params.round })
	const scope = [
		...(params.step === undefined ? [] : ['--step', String(params.step)]),
		...(params.round === undefined ? [] : ['--round', String(params.round)]),
	]
	const started = judgingStation({ lot, words: ['start', params.station, ...scope] })
	const run = /--run (\S+)/.exec(started.output)?.[1]
	if (run === undefined) throw new Error(`no run in the start answer: ${started.output}`)
	const verdict = params.verdict === undefined ? [] : ['--verdict', params.verdict]
	const ended = judgingStation({ lot, words: ['end', params.station, '--run', run, ...verdict] })
	if (ended.exitCode !== 0) throw new Error(`the ${params.station} end failed: ${ended.output}`)
}
