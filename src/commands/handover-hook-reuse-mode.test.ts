/** `handover run` after a hook that reused a record: the hook record's step note names the mode of that record. */

import {
	TEST_HOOK_STEP,
	WRITTEN_REUSE_AT,
	WRITTEN_REUSE_HEAD,
} from '../../test/gate-hook.constants.ts'
import { readRecordFile } from '../../test/gate-records.ts'
import {
	HOOK_RECORD_FILE,
	SCRATCH_REPOSITORY_TIMEOUT,
} from '../../test/scratch-checks.constants.ts'
import {
	createCounter,
	createHookedPackage,
	editReadLot,
	runFolder,
	writeReadLotHandover,
} from '../../test/scratch-checks.ts'
import { GATE_HOOK_STEP_REUSED_LINE } from '../lib/gate/gate-config.constants.ts'

import { describe, expect, it } from 'vitest'

import type { GateRecord } from '../lib/gate-records/gate-records.types.ts'

/** A shell command printing each line as given. */
function printLines(lines: readonly string[]): string {
	return `printf '%s\\n' ${lines.map((line) => `'${line.replaceAll("'", "'\\''")}'`).join(' ')}`
}

/** The line `gate --hook` prints for the step `tests` answered from a record of the run `mode`. */
function reusedLineOf(params: { mode: string }): string {
	return GATE_HOOK_STEP_REUSED_LINE.replace('{step}', 'tests')
		.replace('{mode}', params.mode)
		.replace('{at}', WRITTEN_REUSE_AT)
		.replace('{head}', WRITTEN_REUSE_HEAD)
}

describe(
	'handover run: the note of a hook step that reused names the answering record',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it.each([
			{
				label: 'a fast record',
				mode: 'fast',
				note: `reused gate --fast of ${WRITTEN_REUSE_AT} (HEAD ${WRITTEN_REUSE_HEAD})`,
			},
			{
				label: 'a word outside the six modes',
				mode: 'banana',
				note: `reused a gate run of ${WRITTEN_REUSE_AT} (HEAD ${WRITTEN_REUSE_HEAD})`,
			},
			{
				label: 'a full record',
				mode: 'full',
				note: `reused gate --full of ${WRITTEN_REUSE_AT} (HEAD ${WRITTEN_REUSE_HEAD})`,
			},
		])('$label → the recorded step note reads $note', async ({ mode, note }) => {
			const root = createHookedPackage({
				hookCounter: createCounter(),
				gateCounter: createCounter(),
				hookExtra: printLines([
					'',
					`> demo@1.0.0 ${TEST_HOOK_STEP}`,
					'> node src/cli.ts gate --hook',
					reusedLineOf({ mode }),
				]),
			})
			editReadLot(root)
			const { out } = writeReadLotHandover(root)

			const ran = await runFolder({ out })

			expect(ran.exitCode).toBe(0)
			expect(
				readRecordFile<GateRecord>({ root, name: HOOK_RECORD_FILE })?.steps.find(
					(step) => step.name === TEST_HOOK_STEP,
				),
			).toMatchObject({ status: 'passed', note })
		})
	},
)
