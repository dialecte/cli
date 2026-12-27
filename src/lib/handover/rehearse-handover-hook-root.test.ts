/**
 * A rehearsal whose `DIALECTE_SCRATCH` is too long for a tool's socket runs its hook with a temporary folder in the
 * short system folder, and removes it.
 */
import { existsSync, readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

import { SCRATCH_REPOSITORY_TIMEOUT } from '../../../test/scratch-checks.constants.ts'
import {
	createCounter,
	createHookedPackage,
	editReadLot,
	runFolder,
	writeReadLotHandover,
} from '../../../test/scratch-checks.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { shellQuote } from '../shell-quote.ts'

import { describe, expect, it, vi } from 'vitest'

describe.skipIf(process.platform === 'win32')(
	"handover run --rehearse: the hook's temporary folder",
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it('DIALECTE_SCRATCH too long for a socket → the hook TMPDIR is a dlt-hook- folder directly in /tmp, gone after the run', async () => {
			const seen = join(temporaryFolder('dialecte-seen-'), 'tmpdir')
			const root = createHookedPackage({
				hookCounter: createCounter(),
				gateCounter: createCounter(),
				hookExtra: `printf '%s' "$TMPDIR" > ${shellQuote(seen)}`,
			})
			editReadLot(root)
			const { out } = writeReadLotHandover(root)
			// 60 bytes under a folder of its own: past the socket limit wherever the system's temporary folder is
			vi.stubEnv(
				'DIALECTE_SCRATCH',
				join(temporaryFolder('dialecte-scratch-long-'), 'x'.repeat(60)),
			)
			try {
				const run = await runFolder({ out, argv: ['--rehearse'] })
				const hookTemporary = readFileSync(seen, 'utf8')

				expect({
					exitCode: run.exitCode,
					parent: dirname(hookTemporary),
					name: basename(hookTemporary),
					left: existsSync(hookTemporary),
				}).toEqual({
					exitCode: 0,
					parent: '/tmp',
					name: expect.stringMatching(/^dlt-hook-/),
					left: false,
				})
			} finally {
				vi.unstubAllEnvs()
			}
		})
	},
)
