/** A station lot whose worktree is a real git repository with committed files: the Given of the tree-book cases. */
import { readFileSync } from 'node:fs'

import { createStationLot } from './lot-station-workspace.ts'
import { judgingStation } from './runner-attestation.ts'
import { git, writeFiles } from './scratch-repository.ts'
import {
	STATION_TREE_ANCHOR_STATION,
	STATION_TREE_COMMIT_MESSAGE,
	STATION_TREE_COMMITTED_FILES,
} from './station-tree-lot.constants.ts'

import type { AnchorVerdict } from './frozen-edit-lot.types.ts'
import type { StationLot } from './lot-station-workspace.types.ts'
import type { RawEventLine } from './station-tree-lot.types.ts'

/** A working lot whose worktree is the workspace's repository, with the committed files of the constants on top of its first commit. */
export function createStationTreeLot(): StationLot {
	const lot = createStationLot({ repositoryIsWorktree: true })
	writeFiles({ root: lot.worktree, files: { ...STATION_TREE_COMMITTED_FILES } })
	git({ root: lot.worktree, args: ['add', '-A'] })
	git({ root: lot.worktree, args: ['commit', '-q', '-m', STATION_TREE_COMMIT_MESSAGE] })
	return lot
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
