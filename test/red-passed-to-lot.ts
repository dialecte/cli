/**
 * The lots of the rows of a red passed through a `moved` entry: a real lot worktree driven by the tdd runs and the
 * lot's verbs, each dated after the one before it.
 */
import { rmSync } from 'node:fs'
import { basename, join } from 'node:path'

import { readEvents } from '../src/lib/events/read-events.ts'
import { readPackageJson } from '../src/lib/package-json.ts'
import { EDIT_STATIONS } from '../src/lib/store/next-station.constants.ts'
import { walkStationOf } from '../src/lib/store/station-order.ts'
import { STORE_FILES } from '../src/lib/store/store.constants.ts'
import { GREEN_BALANCE_DETAILS } from '../src/lib/tdd/green-books.constants.ts'
import { resolveTddBase } from '../src/lib/tdd/tdd-base.ts'
import { rebuiltLot, tddIn } from './carry-tdd-workspace.ts'
import { isWalkRecord } from './lot-station-workspace.ts'
import { refusedLineOf } from './orphaned-reds-lot.ts'
import { ADD_FILE, ADD_IMPORT, MOVE_REASON, REVISE_REASON } from './red-passed-to-lot.constants.ts'
import { writeFiles } from './scratch-repository.ts'
import { recordRaw } from './tdd-drift-lot.ts'
import {
	handToImplementer,
	lotVerbIn,
	reviseEntries,
	startTestWriter,
	stationStartOf,
} from './tdd-store-lot-package.ts'

import type { RedPassedLot, TestFileParams } from './red-passed-to-lot.types.ts'

/** A test file of `add`: its extra imports, then one `it` per `[title, call]`, inside `describe` when given. */
export function testFileOf(params: TestFileParams): string {
	const cases = params.cases.map(([title, call]) => `it('${title}', () => { ${call} })`)
	return [
		ADD_IMPORT,
		...(params.imports ?? []),
		"import { describe, expect, it } from 'vitest'",
		'void add',
		'void describe',
		...(params.describe === undefined
			? cases
			: [`describe('${params.describe}', () => {`, ...cases, '})']),
		'',
	].join('\n')
}

/** A lot whose base holds `files` over the production `add`. */
export async function lotWith(params: {
	add: string
	files?: Record<string, string>
}): Promise<RedPassedLot> {
	const lot = await rebuiltLot({
		committed: { [ADD_FILE]: params.add, ...params.files },
		source: { canned: true },
		rebuilt: {},
		from: false,
	})
	let minute = 0
	return {
		lot,
		root: lot.worktree,
		now: () => new Date(Date.UTC(2026, 11, 25, 12, minute++)),
	}
}

export function write(params: { lot: RedPassedLot; files: Record<string, string> }): void {
	writeFiles({ root: params.lot.root, files: params.files })
}

/**
 * `files`, production only, written by the lot's implementer: a running test-writer is handed over first, and the
 * implementer that call started is ended after, so the test files the scenario writes next are no station's. With no
 * implementer to start once an edit station has ended, the write is recorded as one implementer run, raw.
 */
export async function writeProduction(params: {
	lot: RedPassedLot
	files: Record<string, string>
}): Promise<void> {
	const { root } = params.lot
	const before = stationStartOf(root).run
	await handToImplementer({ root })
	const { name, run } = stationStartOf(root)
	if (run === before) return writeAsImplementer({ ...params, name })
	write(params)
	const argv = ['station', name, 'end', 'implementer', '--run', run]
	await lotVerbIn({ root, argv, now: new Date() })
}

/** `files` written; between a raw implementer start and end when an edit station of the lot has ended. */
function writeAsImplementer(params: {
	lot: RedPassedLot
	files: Record<string, string>
	name: string
}): void {
	const { root } = params.lot
	const eventsFile = join(params.lot.lot.lotFolder, STORE_FILES.events)
	const ended = readEvents({ file: eventsFile }).events.some(
		(event) =>
			event.kind === 'station.end' &&
			!isWalkRecord(event) &&
			EDIT_STATIONS.some((edit) => edit === walkStationOf(String(event.station))),
	)
	if (!ended) return write(params)
	const base = resolveTddBase({ root, packageJson: readPackageJson(root) })
	if ('failure' in base) throw new Error(base.failure)
	const side = {
		root,
		lot: { name: params.name, eventsFile },
		run: `written-${readEvents({ file: eventsFile }).events.length}`,
		station: 'implementer',
		fields: { lotBase: base.commit },
	}
	recordRaw({ ...side, kind: 'station.start' })
	write(params)
	recordRaw({ ...side, kind: 'station.end' })
}

export function remove(params: { lot: RedPassedLot; file: string }): void {
	rmSync(join(params.lot.root, params.file))
}

/** `tdd <words>` in the lot's worktree. */
export function tdd(params: { lot: RedPassedLot; words: string[] }) {
	return tddIn({ cwd: params.lot.root, argv: params.words, now: params.lot.now() })
}

export async function move(params: { lot: RedPassedLot; from: string; to: string }): Promise<void> {
	await lotVerbIn({
		root: params.lot.root,
		argv: ['moved', params.from, params.to, MOVE_REASON],
		now: params.lot.now(),
	})
}

export async function accept(params: {
	lot: RedPassedLot
	testCase: string
	reason: string
}): Promise<void> {
	await lotVerbIn({
		root: params.lot.root,
		argv: ['accept', params.testCase, params.reason],
		now: params.lot.now(),
	})
}

/** The lot's test-writer station started, then `testCase` declared revised. */
export async function revise(params: { lot: RedPassedLot; testCase: string }): Promise<void> {
	const { lot } = params
	await startTestWriter({ root: lot.root, lot: { name: basename(lot.lot.lotFolder) } })
	await reviseEntries({
		root: lot.root,
		entries: [{ case: params.testCase, reason: REVISE_REASON }],
	})
}

/** The refused lines of the red of `label` whose test file left the change. */
export function leftChangeLinesOf(label: string): string[] {
	return [refusedLineOf({ label, detail: GREEN_BALANCE_DETAILS['left-change'] })]
}

/** The refused lines of the red of `label` whose file no longer holds it. */
export function leftFileLinesOf(label: string): string[] {
	return [refusedLineOf({ label, detail: GREEN_BALANCE_DETAILS['left-file'] })]
}
