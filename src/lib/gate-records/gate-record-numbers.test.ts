/**
 * A gate record carries its gate sequence number: a reader takes no record without one (one an older cli wrote), and
 * a run answered from a stored record names that record's number as well as its own.
 */
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { gateRecordOf, writeGateCounter } from '../../../test/gate-record-fixtures.ts'
import { gitPathOf, readRecordFile } from '../../../test/gate-records.ts'
import {
	FAST_RECORD_FILE,
	SCRATCH_REPOSITORY_TIMEOUT,
} from '../../../test/scratch-checks.constants.ts'
import { createGatePackage } from '../../../test/scratch-checks.ts'
import { createScratchRepository } from '../../../test/scratch-repository.ts'
import { commonGitDirOf } from '../../../test/scratch-tree.ts'
import { runGate } from '../../commands/gate.ts'
import { readGateRecordResult, readHookHead, readRecordTimes } from '../events/record-times.ts'
import { readTreeRecords } from './check-store.ts'
import { CHECK_STORE_FOLDER, GATE_RECORD_FILE } from './gate-records.constants.ts'
import { readContribRecord, readGateRecords, readReleaseRecord } from './gate-records.ts'

import { describe, expect, it } from 'vitest'

import type { CheckKey, GateRecord, GateRecordMode } from './gate-records.types.ts'

/** The tree the stored records of R-2 are keyed on. */
const TREE = 'a'.repeat(40)

/** The key of the stored records of R-2. */
const KEY: CheckKey = {
	tree: TREE,
	lockHash: 'b'.repeat(64),
	commandHash: 'c'.repeat(64),
	linked: 'd'.repeat(64),
}

/** A record of `mode` as a cli before the gate sequence wrote it: every field but the number. */
function unnumberedOf(overrides: Partial<GateRecord>): Omit<GateRecord, 'seq'> {
	const { seq: _seq, ...unnumbered } = gateRecordOf(overrides)
	return unnumbered
}

/** The record file of each mode of `modes` in the worktree `root`, written without a number. */
function writeUnnumbered(params: { root: string; modes: GateRecordMode[] }): void {
	for (const mode of params.modes)
		writeFileSync(
			gitPathOf({ root: params.root, name: GATE_RECORD_FILE.replace('{mode}', mode) }),
			`${JSON.stringify(unnumberedOf({ mode }), null, 2)}\n`,
		)
}

describe(
	'gate records: one without a number is not read',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('R-1: the fast, release and contrib record files without a number → readGateRecords gives none, the release and contrib records are undefined', () => {
			const root = createScratchRepository({ 'src/a.ts': 'export {}\n' })
			writeUnnumbered({ root, modes: ['fast', 'release', 'contrib'] })

			expect({
				gate: readGateRecords(root),
				release: readReleaseRecord(root),
				contrib: readContribRecord(root),
			}).toEqual({ gate: [], release: undefined, contrib: undefined })
		})

		it('R-2: a store file holding a record without a number, one numbered 0 and one numbered 3 → readTreeRecords gives the one numbered 3 only', () => {
			const root = createScratchRepository({ 'src/a.ts': 'export {}\n' })
			const steps = [{ name: 'check', status: 'passed' as const, counts: {} }]
			const zero = gateRecordOf({ key: KEY, steps, seq: 0 })
			const numbered = gateRecordOf({ key: KEY, steps, seq: 3 })
			const folder = join(commonGitDirOf(root), CHECK_STORE_FOLDER)
			mkdirSync(folder)
			writeFileSync(
				join(folder, `${TREE}.json`),
				`${JSON.stringify([unnumberedOf({ key: KEY, steps }), zero, numbered], null, 2)}\n`,
			)

			expect(readTreeRecords({ root, tree: TREE })).toEqual([numbered])
		})

		it("R-4: the fast and hook record files without a number → the fast record's result null, its time null, the hook's head undefined", () => {
			const root = createScratchRepository({ 'src/a.ts': 'export {}\n' })
			writeUnnumbered({ root, modes: ['fast', 'hook'] })

			const times = readRecordTimes({ worktree: root })
			expect({
				result: readGateRecordResult({ worktree: root, mode: 'fast' }),
				gateFast: times.gone ? 'gone' : times.times.gateFast,
				hookHead: readHookHead({ worktree: root }),
			}).toEqual({ result: null, gateFast: null, hookHead: undefined })
		})
	},
)

describe(
	'gate records: a run answered from a stored record',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it("R-3: a stored green record numbered 4, the counter at 4, answers gate --fast → the new record's reused number is 4, its own 5", async () => {
			const root = createGatePackage({ fast: [{ name: 'unit', run: 'true' }] })
			await runGate({ cwd: root, argv: ['--fast'] })
			const commonDir = commonGitDirOf(root)
			const folder = join(commonDir, CHECK_STORE_FOLDER)
			const [file] = readdirSync(folder)
			const stored = JSON.parse(readFileSync(join(folder, file), 'utf8')) as GateRecord[]
			const numbered = stored.map((record) => gateRecordOf({ ...record, seq: 4 }))
			writeFileSync(join(folder, file), `${JSON.stringify(numbered, null, 2)}\n`)
			writeGateCounter({ commonDir, value: 4 })
			rmSync(gitPathOf({ root, name: FAST_RECORD_FILE }))

			await runGate({ cwd: root, argv: ['--fast'] })

			const record = readRecordFile<GateRecord>({ root, name: FAST_RECORD_FILE })
			expect({ reused: record?.reused?.seq, seq: record?.seq }).toEqual({ reused: 4, seq: 5 })
		})
	},
)
