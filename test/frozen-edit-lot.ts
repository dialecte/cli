/** A station-tree lot whose ledger freezes test code, with the walk's records and the anchor end: the Given of the frozen-edit cases. */
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { appendEntries, hashTestCode, ledgerPath } from '../src/lib/tdd/tdd-files.ts'
import {
	FROZEN_EDIT_COMMIT_MESSAGE,
	FROZEN_EDIT_COMMITTED_FILES,
	FROZEN_EDIT_FROZEN_FILES,
	FROZEN_EDIT_LEDGER_AT,
	FROZEN_EDIT_OPEN_FILE,
} from './frozen-edit-lot.constants.ts'
import { recordWalkUpTo, station } from './lot-station-workspace.ts'
import { judgingStation } from './runner-attestation.ts'
import { git, writeFiles } from './scratch-repository.ts'
import { STATION_TREE_ANCHOR_STATION } from './station-tree-lot.constants.ts'
import { createStationTreeLot } from './station-tree-lot.ts'

import type { TddEntry } from '../src/lib/tdd/tdd.types.ts'
import type { StationLot } from './lot-station-workspace.types.ts'

/** A station-tree lot with the frozen-edit files committed, the ledger's two freezes written, and the walk recorded up to the test review. */
export function createFrozenEditLot(): StationLot {
	const lot = frozenEditFilesCommitted()
	recordWalkUpTo({ lot, station: STATION_TREE_ANCHOR_STATION, step: 1 })
	appendLedger({ lot, entries: ledgerEntriesOf({ lot }) })
	return lot
}

/** The same lot with the walk recorded up to the reviewer of `round` instead: a fixer can start. */
export function createFrozenEditLotAtRound(params: { round: number }): StationLot {
	const lot = frozenEditFilesCommitted()
	recordWalkUpTo({ lot, station: 'reviewer', round: params.round })
	appendLedger({ lot, entries: ledgerEntriesOf({ lot }) })
	return lot
}

/** A station-tree lot with the frozen-edit files committed on top of it. */
function frozenEditFilesCommitted(): StationLot {
	const lot = createStationTreeLot()
	writeFiles({ root: lot.worktree, files: { ...FROZEN_EDIT_COMMITTED_FILES } })
	git({ root: lot.worktree, args: ['add', '-A'] })
	git({ root: lot.worktree, args: ['commit', '-q', '-m', FROZEN_EDIT_COMMIT_MESSAGE] })
	return lot
}

/** The two entries of the fixture ledger: a freeze of the frozen files, a freeze that leaves the open file open. */
export function ledgerEntriesOf(params: { lot: StationLot }): TddEntry[] {
	const root = params.lot.worktree
	const frozen: Record<string, string> = {}
	for (const file of FROZEN_EDIT_FROZEN_FILES) frozen[file] = hashTestCode({ root, file })
	return [
		{ kind: 'freeze', files: frozen, at: FROZEN_EDIT_LEDGER_AT },
		{
			kind: 'freeze',
			files: {},
			open: {
				[FROZEN_EDIT_OPEN_FILE]: {
					hash: hashTestCode({ root, file: FROZEN_EDIT_OPEN_FILE }),
					refused: [{ row: 'c', reason: 'refused' }],
				},
			},
			at: FROZEN_EDIT_LEDGER_AT,
		},
	]
}

/** Appends `entries` to the lot's worktree ledger, as a red would. */
export function appendLedger(params: { lot: StationLot; entries: TddEntry[] }): void {
	const refused = appendEntries({ root: params.lot.worktree, entries: params.entries })
	if (refused !== undefined) throw new Error(`the ledger refused the entries: ${refused.refused}`)
}

/** Replaces the worktree's ledger by one holding only `entries` (the reset `appendEntries` makes of an unreadable file). */
export function replaceLedger(params: { lot: StationLot; entries: TddEntry[] }): void {
	rmSync(ledgerPath(params.lot.worktree))
	appendLedger(params)
}

/** A freeze of `files` as they read now: what a plain `tdd red` appends after an edit. */
export function refreezeEntry(params: { lot: StationLot; files: string[] }): TddEntry {
	const files: Record<string, string> = {}
	for (const file of params.files) files[file] = hashTestCode({ root: params.lot.worktree, file })
	return { kind: 'freeze', files, at: '2026-01-02T00:00:00.000Z' }
}

/** Starts `name` at step 1 and returns its run. */
export function startStep(params: { lot: StationLot; name: string }): string {
	const started = judgingStation({ lot: params.lot, words: ['start', params.name, '--step', '1'] })
	const run = /--run (\S+)/.exec(started.output)?.[1]
	if (run === undefined) throw new Error(`no run in the start answer: ${started.output}`)
	return run
}

/** Ends the run of `name` through the verb: the call a case judges. */
export function endRun(params: { lot: StationLot; name: string; run: string; words: string[] }) {
	const words = ['end', params.name, '--run', params.run, ...params.words]
	return params.name === 'test-reviewer'
		? judgingStation({ lot: params.lot, words })
		: station(params.lot, words)
}

/** The lot's event lines with `fields` removed from every `station.end`: an end written before this lot. */
export function stripEndFields(params: { lot: StationLot; fields: string[] }): void {
	const lines = readFileSync(params.lot.eventsFile, 'utf8')
		.split('\n')
		.filter((line) => line.trim() !== '')
		.map((line) => {
			const event = JSON.parse(line) as Record<string, unknown>
			if (event.kind === 'station.end') for (const field of params.fields) delete event[field]
			return JSON.stringify(event)
		})
	writeFileSync(params.lot.eventsFile, `${lines.join('\n')}\n`)
}

/** Overwrites `file` of the worktree. */
export function overwriteFile(params: { lot: StationLot; file: string; text: string }): void {
	writeFileSync(join(params.lot.worktree, params.file), params.text)
}

/** A reviewer's round start and its end with the word that asks a fix: the end the fixer's cases read as the last one. */
export function recordReviewerFixEnd(params: { lot: StationLot; round: number }): void {
	const started = judgingStation({
		lot: params.lot,
		words: ['start', 'reviewer', '--round', String(params.round)],
	})
	const run = /--run (\S+)/.exec(started.output)?.[1]
	if (run === undefined) throw new Error(`no run in the start answer: ${started.output}`)
	const ended = judgingStation({
		lot: params.lot,
		words: ['end', 'reviewer', '--run', run, '--verdict', 'fix-then-repass'],
	})
	if (ended.exitCode !== 0) throw new Error(`the reviewer end failed: ${ended.output}`)
}

/** Starts a fixer for `round` and returns its run. */
export function startFixer(params: { lot: StationLot; round: number }): string {
	const started = station(params.lot, ['start', 'fixer', '--round', String(params.round)])
	const run = /--run (\S+)/.exec(started.output)?.[1]
	if (run === undefined) throw new Error(`no run in the start answer: ${started.output}`)
	return run
}
