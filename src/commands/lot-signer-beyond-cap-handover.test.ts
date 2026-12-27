/**
 * A placeholder is refused on every form (SGN-1 D2): `lot snapshot --beyond-cap` of a hand-over folder that is no store
 * lot refuses `--by <your name>` too, with no decisions row and no round.
 */
import { mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { createScratchRepository, temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const ROWS = [
	{
		by: '<your name>',
		outcome: 'refused, nothing written',
		exitCode: 2,
		output:
			'snapshot: refused: --by <your name> is a placeholder, not a name: sign with your own name',
		added: [],
	},
]

describe(
	'lot snapshot --beyond-cap of a hand-over folder that is no lot',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each(ROWS)('--by $by -> $outcome', ({ by, exitCode, output, added }) => {
			const root = createScratchRepository()
			// a hand-over folder stays outside every repository
			const folder = join(temporaryFolder('dialecte-handover-'), 'topic-2026-11-17')
			mkdirSync(folder, { recursive: true })
			const first = runLot({ cwd: root, argv: ['snapshot', folder, '--round', '1'] })
			if (first.exitCode !== 0) throw new Error(first.output)
			const before = readdirSync(folder)

			const result = runLot({
				cwd: root,
				argv: [
					'snapshot',
					folder,
					'--round',
					'2',
					'--beyond-cap',
					'--by',
					by,
					'--reason',
					'one more round',
				],
			})

			expect({
				exitCode: result.exitCode,
				output: result.output,
				added: readdirSync(folder).filter((name) => !before.includes(name)),
			}).toEqual({ exitCode, output, added })
		})
	},
)
