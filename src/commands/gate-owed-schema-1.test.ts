/**
 * `gate --fast` in a lot's worktree owes the files of the open entries of a `tests.json` an older cli wrote (schema
 * 1): the named entry of a real lot store's file is re-run once, and a pass clears it.
 */
import { copyFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { createStepLot } from '../../test/step-events-lot.ts'
import { STORE_FILES } from '../lib/store/store.constants.ts'
import { runGate } from './gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

/** The file the named entry of `schema-1-named-failure` failed, committed in the lot's package. */
const NAMED_KEY = 'src/commands/lot-describe.test.ts'

/** The calls file of the stand-in, in its state folder. */
const CALLS_FILE = 'calls.txt'

/**
 * A stand-in for vitest, its calls appended to `calls.txt` in `state` (outside the repository): a run holding
 * `--changed` passes on one file of its own; any other run passes every `*.test.ts` word it is given.
 */
function passingVitest(state: string): string {
	return `
printf '%s\\n' "$*" >> '${state}/${CALLS_FILE}'
case " $* " in *" --changed "*) printf ' \\342\\234\\223 src/changed.test.ts (1 test)\\n Test Files  1 passed (1)\\n      Tests  1 passed (1)\\n'; exit 0 ;; esac
ran=0
for word in "$@"; do case "$word" in *.test.ts) ran=$((ran + 1)); printf ' \\342\\234\\223 %s (1 test)\\n' "$word" ;; esac; done
printf ' Test Files  %s passed (%s)\\n      Tests  %s passed (%s)\\n' "$ran" "$ran" "$ran" "$ran"
`
}

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('gate --fast over a schema-1 tests.json', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('a named entry whose file HEAD holds -> its file run once as owed, the pass clearing the entry', async () => {
		const state = temporaryFolder('dialecte-owed-schema-1-')
		const lot = createStepLot({
			fast: [
				{ name: 'unit', run: 'sh ./vitest run --changed', counts: 'tests', changedOnly: true },
			],
			files: { vitest: passingVitest(state), [NAMED_KEY]: '' },
		})
		copyFileSync(
			join(
				import.meta.dirname,
				'..',
				'lib',
				'tdd',
				'fixtures',
				'tests-json',
				'schema-1-named-failure.json',
			),
			join(lot.lotFolder, STORE_FILES.tests),
		)

		await runGate({ cwd: lot.worktree, argv: [] })

		const calls = existsSync(join(state, CALLS_FILE))
			? readFileSync(join(state, CALLS_FILE), 'utf8').trim().split('\n')
			: []
		const failures = JSON.parse(readFileSync(join(lot.lotFolder, STORE_FILES.tests), 'utf8')).gate
			?.failures
		expect({ owed: calls.filter((call) => call.includes(NAMED_KEY)).length, failures }).toEqual({
			owed: 1,
			failures: [],
		})
	})
})
