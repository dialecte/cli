/**
 * `lot moved` through the sync `runLot` (design CID-1 step 3, row 3.6): two case-form words are resolved against the
 * cases, which only the async `runLotCommand` reads, so `runLot` refuses them; every mixed, usage, file or glob form
 * keeps today's path and line.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { A4B_LABEL, A4_LABEL } from '../../test/retire-lot.constants.ts'
import { initializeRepository, temporaryFolder } from '../../test/scratch-repository.ts'
import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { LOT_FILE } from '../lib/worktree/worktree.constants.ts'
import { LOT_MOVED_MIXED, LOT_NOT_RUN_BY_RUN_LOT } from './lot.constants.ts'
import { runLot } from './lot.ts'

import { describe, expect, it } from 'vitest'

const REASON = 'the case id names the case'

describe('lot moved through the sync runLot', () => {
	/** A package folder whose lot file holds `{}`. */
	function declaredPackage(): string {
		return initializeRepository({
			root: temporaryFolder('dialecte-lot-case-id-'),
			files: { 'package.json': '{}\n', [LOT_FILE]: '{}\n' },
		})
	}

	it('3.6 two case-form words → exit 2, LOT_NOT_RUN_BY_RUN_LOT, nothing written', () => {
		const root = declaredPackage()

		const result = runLot({ cwd: root, argv: ['moved', A4_LABEL, A4B_LABEL, REASON] })

		expect({ result, lotFile: readFileSync(join(root, LOT_FILE), 'utf8') }).toEqual({
			result: {
				exitCode: 2,
				output: fillMessage({ template: LOT_NOT_RUN_BY_RUN_LOT, values: { verb: 'moved' } }),
			},
			lotFile: '{}\n',
		})
	})

	it.each([
		{
			name: 'mixed, a case and a file',
			argv: ['moved', A4_LABEL, 'src/b.test.ts', REASON],
			output: () =>
				LOT_MOVED_MIXED.replace('{from}', JSON.stringify(A4_LABEL)).replace(
					'{to}',
					JSON.stringify('src/b.test.ts'),
				),
			exitCode: 2,
			lotFile: '{}\n',
		},
		{
			name: 'usage, no reason',
			argv: ['moved', A4_LABEL, A4B_LABEL],
			output: () => renderLotUsage(),
			exitCode: 2,
			lotFile: '{}\n',
		},
		{
			name: 'a file and a glob',
			argv: ['moved', 'src/a.test.ts', 'src/a-*.test.ts', REASON],
			output: (root: string) => `lot: ${join(root, LOT_FILE)} written`,
			exitCode: 0,
			lotFile: `${JSON.stringify(
				{ moved: [{ from: 'src/a.test.ts', to: 'src/a-*.test.ts', reason: REASON }] },
				null,
				'\t',
			)}\n`,
		},
	])('pin: 3.6 $name → today’s path, line and lot file', (row) => {
		const root = declaredPackage()

		const result = runLot({ cwd: root, argv: row.argv })

		expect({ result, lotFile: readFileSync(join(root, LOT_FILE), 'utf8') }).toEqual({
			result: { exitCode: row.exitCode, output: row.output(root) },
			lotFile: row.lotFile,
		})
	})
})
