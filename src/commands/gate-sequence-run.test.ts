/**
 * Every gate record of a lot's worktree takes the next number of its repository's gate sequence, under the hold: a
 * hold refused before the steps runs nothing, a hold refused after them leaves the run off record (exit 1), and a
 * fold that cannot be written keeps the earlier record for the next fold. In a lot's worktree a given store other than
 * the repository's is refused.
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { runHookIn } from '../../test/gate-hook.ts'
import { gitPathOf, readRecordFile } from '../../test/gate-records.ts'
import {
	FAST_RECORD_FILE,
	SCRATCH_REPOSITORY_TIMEOUT,
} from '../../test/scratch-checks.constants.ts'
import { createScratchRepository, temporaryFolder } from '../../test/scratch-repository.ts'
import { commonGitDirOf } from '../../test/scratch-tree.ts'
import { createStepLot } from '../../test/step-events-lot.ts'
import {
	GATE_RECORD_FILE,
	HOOK_GATE_RECORD_MODE,
} from '../lib/gate-records/gate-records.constants.ts'
import {
	GATE_SEQUENCE_FILE,
	GATE_SEQUENCE_LOT_STORE,
} from '../lib/gate-records/gate-sequence.constants.ts'
import { shellQuote } from '../lib/shell-quote.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { readTestsRecord } from '../lib/tdd/tests-record.ts'
import { runGate } from './gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { GateRecord } from '../lib/gate-records/gate-records.types.ts'
import type { GateStep } from '../lib/gate/gate-config.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** What a damaged counter holds: no number. */
const DAMAGED_COUNTER = 'abc'

/** The line a run whose record is not numbered ends with. */
const NOT_ON_RECORD = 'this run is not on record'

/** The record file of `gate --hook`'s own run. */
const HOOK_GATE_RECORD_FILE = GATE_RECORD_FILE.replace('{mode}', HOOK_GATE_RECORD_MODE)

/** A step running the shell script at `script` (outside the repository): what it does is the script's. */
function scriptStep(script: string): GateStep {
	return { name: 'unit', run: `sh ${shellQuote(script)}` }
}

/** A step that prints a test runner's summary, counted: its run writes the lot's gate part. */
const COUNTED_STEP: GateStep = {
	name: 'unit',
	run: "printf ' Test Files  1 passed (1)\\n      Tests  2 passed (2)\\n'",
	counts: 'tests',
}

/** A step that touches `marker` (outside the repository): the marker says it ran. */
function markerStep(marker: string): GateStep {
	return { name: 'unit', run: `touch ${shellQuote(marker)}` }
}

/** A lot whose fast and full lists run the marker step; the marker's path, not written yet. */
function markedLot() {
	const marker = join(temporaryFolder('gate-sequence-marker-'), 'ran')
	const lot = createStepLot({ fast: [markerStep(marker)], full: [markerStep(marker)] })
	return { lot, marker, commonDir: commonGitDirOf(lot.worktree) }
}

/** The text of the sequence's counter in `commonDir`; undefined when there is none. */
function counterOf(commonDir: string): string | undefined {
	const path = join(commonDir, GATE_SEQUENCE_FILE)
	return existsSync(path) ? readFileSync(path, 'utf8').trim() : undefined
}

/** The counter of `commonDir` damaged: it holds no number. */
function damageCounter(commonDir: string): void {
	writeFileSync(join(commonDir, GATE_SEQUENCE_FILE), DAMAGED_COUNTER)
}

/** The worktree's record of `name`; undefined when there is none. */
function recordOf(params: { worktree: string; name: string }): GateRecord | undefined {
	return readRecordFile<GateRecord>({ root: params.worktree, name: params.name })
}

describe('gate: a record numbered under the hold', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it("G-1: gate --fast green in a lot's worktree → its record holds the store's next number, the one the counter holds", async () => {
		const { lot, commonDir } = markedLot()

		await runGate({ cwd: lot.worktree, argv: ['--fast'] })

		const seq = recordOf({ worktree: lot.worktree, name: FAST_RECORD_FILE })?.seq ?? 0
		expect({ numbered: Number.isInteger(seq) && seq >= 1, counter: counterOf(commonDir) }).toEqual({
			numbered: true,
			counter: String(seq),
		})
	})

	it("G-4: gate --fast green in a lot's worktree, a step counting tests → tests.json's gate part holds the number of the run's record", async () => {
		const lot = createStepLot({ fast: [COUNTED_STEP] })

		await runGate({ cwd: lot.worktree, argv: ['--fast'] })

		const seq = recordOf({ worktree: lot.worktree, name: FAST_RECORD_FILE })?.seq ?? 0
		expect({
			numbered: seq >= 1,
			part: readTestsRecord({ folder: lot.lotFolder })?.gate?.seq,
		}).toEqual({
			numbered: true,
			part: seq,
		})
	})

	it("L-2: the lot repository's own common dir given as the check store → the run is its own: numbered by its counter, no rehearsal origin", async () => {
		const { lot, commonDir } = markedLot()

		const result = await runGate({ cwd: lot.worktree, argv: ['--fast'], checkStore: commonDir })

		const record = recordOf({ worktree: lot.worktree, name: FAST_RECORD_FILE })
		expect({
			exitCode: result.exitCode,
			numbered: (record?.seq ?? 0) >= 1,
			counter: counterOf(commonDir),
			origin: record?.origin,
		}).toEqual({ exitCode: 0, numbered: true, counter: String(record?.seq), origin: undefined })
	})
})

describe('gate: a hold refused before the steps', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('G-2a: the counter damaged before the run → exit 1, nothing run, no record', async () => {
		const { lot, marker, commonDir } = markedLot()
		damageCounter(commonDir)

		const result = await runGate({ cwd: lot.worktree, argv: ['--fast'] })

		expect({
			exitCode: result.exitCode,
			nothingRun: result.output.includes('nothing run'),
			ran: existsSync(marker),
			record: recordOf({ worktree: lot.worktree, name: FAST_RECORD_FILE }),
		}).toEqual({ exitCode: 1, nothingRun: true, ran: false, record: undefined })
	})

	it("L-1: another repository's common dir given as the check store in a lot's worktree → exit 1, refused, nothing run, no record, no counter in either store", async () => {
		const { lot, marker, commonDir } = markedLot()
		const other = commonGitDirOf(createScratchRepository({ 'src/a.ts': 'export {}\n' }))

		const result = await runGate({ cwd: lot.worktree, argv: ['--fast'], checkStore: other })

		expect({
			exitCode: result.exitCode,
			refused: result.output.includes(GATE_SEQUENCE_LOT_STORE),
			ran: existsSync(marker),
			record: recordOf({ worktree: lot.worktree, name: FAST_RECORD_FILE }),
			counters: [counterOf(commonDir), counterOf(other)],
		}).toEqual({
			exitCode: 1,
			refused: true,
			ran: false,
			record: undefined,
			counters: [undefined, undefined],
		})
	})

	it("L-1b: another repository's common dir given as the check store, gate --hook in a lot's worktree → exit 1, refused, nothing run, no hook-gate record", async () => {
		const { lot, marker } = markedLot()
		const other = commonGitDirOf(createScratchRepository({ 'src/a.ts': 'export {}\n' }))

		const result = await runHookIn({ cwd: lot.worktree, checkStore: other })

		expect({
			exitCode: result.exitCode,
			refused: result.output.includes(GATE_SEQUENCE_LOT_STORE),
			ran: existsSync(marker),
			record: recordOf({ worktree: lot.worktree, name: HOOK_GATE_RECORD_FILE }),
		}).toEqual({ exitCode: 1, refused: true, ran: false, record: undefined })
	})
})

/** A lot whose fast step damages the repository's counter while it runs (after the run's first hold). */
function damagingLot() {
	const script = join(temporaryFolder('gate-sequence-script-'), 'step.sh')
	const lot = createStepLot({ fast: [scriptStep(script)] })
	const commonDir = commonGitDirOf(lot.worktree)
	writeFileSync(
		script,
		`printf ${shellQuote(DAMAGED_COUNTER)} > ${shellQuote(join(commonDir, GATE_SEQUENCE_FILE))}\n`,
	)
	return { lot, commonDir }
}

describe('gate: a hold refused after the steps', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('G-2b: the step damages the counter → exit 1, the run said not on record, no record, the counter left', async () => {
		const { lot, commonDir } = damagingLot()

		const result = await runGate({ cwd: lot.worktree, argv: ['--fast'] })

		expect({
			exitCode: result.exitCode,
			notOnRecord: result.output.includes(NOT_ON_RECORD),
			record: recordOf({ worktree: lot.worktree, name: FAST_RECORD_FILE }),
			counter: counterOf(commonDir),
		}).toEqual({ exitCode: 1, notOnRecord: true, record: undefined, counter: DAMAGED_COUNTER })
	})

	it('G-2c: the step damages the counter, gate --fast --json → exit 1, not ok, not stored, a warning saying not on record', async () => {
		const { lot } = damagingLot()

		const result = await runGate({ cwd: lot.worktree, argv: ['--fast', '--json'] })

		const json = JSON.parse(result.output) as { ok: boolean; stored: boolean; warnings?: string[] }
		expect({
			exitCode: result.exitCode,
			ok: json.ok,
			stored: json.stored,
			notOnRecord: (json.warnings ?? []).some((line) => line.includes(NOT_ON_RECORD)),
		}).toEqual({ exitCode: 1, ok: false, stored: false, notOnRecord: true })
	})

	it('H-1: the counter damaged, gate --hook → the exit its steps gave, the run said not on record, no hook-gate record', async () => {
		const { lot, commonDir } = markedLot()
		damageCounter(commonDir)

		const result = await runHookIn({ cwd: lot.worktree })

		expect({
			exitCode: result.exitCode,
			notOnRecord: result.output.includes(NOT_ON_RECORD),
			record: recordOf({ worktree: lot.worktree, name: HOOK_GATE_RECORD_FILE }),
		}).toEqual({ exitCode: 0, notOnRecord: true, record: undefined })
	})
})

/** A step failing `src/a.test.ts`, counted: its record opens a failure of the lot's gate part. */
const FAILING_SCRIPT =
	"printf ' \\342\\235\\257 src/a.test.ts (1 test | 1 failed)\\n FAIL  src/a.test.ts > g > c\\n Test Files  1 failed (1)\\n      Tests  1 failed (1)\\n'; exit 1\n"

describe('gate: a fold that cannot be written', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it("G-3: a record left unfolded by a run that ended after this run's first fold, and a tests.json that cannot be written → exit 1, one line saying the fold failed and the run is not on record, the unfolded record kept", async () => {
		const script = join(temporaryFolder('gate-sequence-script-'), 'step.sh')
		writeFileSync(script, FAILING_SCRIPT)
		const lot = createStepLot({ fast: [{ ...scriptStep(script), counts: 'tests' }] })
		await runGate({ cwd: lot.worktree, argv: ['--fast'] })
		const recordPath = gitPathOf({ root: lot.worktree, name: FAST_RECORD_FILE })
		const saved = join(temporaryFolder('gate-sequence-saved-'), FAST_RECORD_FILE)
		copyFileSync(recordPath, saved)
		const tests = join(lot.lotFolder, STORE_FILES.tests)
		writeFileSync(
			script,
			`cp ${shellQuote(saved)} ${shellQuote(recordPath)}\nrm -f ${shellQuote(tests)}\nmkdir ${shellQuote(tests)}\n`,
		)

		const result = await runGate({ cwd: lot.worktree, argv: ['--fast'] })

		const notWritten = result.output
			.split('\n')
			.filter((line) => line.includes('tests.json not written'))
		expect({
			exitCode: result.exitCode,
			notWritten: notWritten.map((line) => line.trimEnd().endsWith(NOT_ON_RECORD)),
			record: readFileSync(recordPath, 'utf8'),
		}).toEqual({ exitCode: 1, notWritten: [true], record: readFileSync(saved, 'utf8') })
	})
})
