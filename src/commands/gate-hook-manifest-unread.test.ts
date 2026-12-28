/**
 * The commit hook of a lot whose hook runs in a package folder: the package's own package.json reads, the one at the top
 * of the lot's worktree does not. Whether a frozen test changed is not known, so the tdd step fails naming that file.
 */
import { join } from 'node:path'

import { FROZEN_EDIT_REWRITE } from '../../test/frozen-edit-lot.constants.ts'
import { createFrozenEditLot, overwriteFile } from '../../test/frozen-edit-lot.ts'
import { linkLot } from '../../test/lot-stores.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { recordAnchorEnd } from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runGate } from './gate.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const PACKAGE_WITH_HOOK =
	'{ "name": "a", "dialecte": { "gate": { "full": [{ "name": "check", "run": "true" }], "hook": [{ "name": "check", "run": "true" }] } } }\n'

describe('gate --hook in a package folder of a lot', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each([
		['no JSON', '{ not json\n', 'it is not JSON'],
		[
			'a dialecte.risk.high that is a text',
			'{ "dialecte": { "risk": { "high": "src/**" } } }\n',
			'"dialecte.risk.high" must be a list of globs',
		],
	])(
		'a frozen test edited, the package.json at the top holding %s -> the tdd step fails naming that file, no step run',
		async (_name, text, words) => {
			const lot = createFrozenEditLot()
			linkLot({ worktree: lot.worktree, lotFolder: lot.lotFolder })
			writeFiles({ root: lot.worktree, files: { 'packages/a/package.json': PACKAGE_WITH_HOOK } })
			git({ root: lot.worktree, args: ['add', '-A'] })
			git({ root: lot.worktree, args: ['commit', '-q', '-m', 'a package folder'] })
			// the review starts over a readable manifest; the top one breaks afterwards
			recordAnchorEnd({ lot })
			writeFiles({ root: lot.worktree, files: { 'package.json': text } })
			git({ root: lot.worktree, args: ['add', '-A'] })
			git({ root: lot.worktree, args: ['commit', '-q', '-m', 'the top manifest'] })
			overwriteFile({ lot, file: 'src/a.test.ts', text: FROZEN_EDIT_REWRITE })
			git({ root: lot.worktree, args: ['add', '-A'] })

			const result = await runGate({ cwd: join(lot.worktree, 'packages/a'), argv: ['--hook'] })

			expect({ exitCode: result.exitCode, output: result.output }).toEqual({
				exitCode: 1,
				output: [
					'FAIL  tdd  whether test code a red froze or left open changed is not known',
					'gate --hook: failed at tdd',
					'--- last lines of tdd ---',
					`gate --hook: the commit of ${lot.name} is refused: whether frozen test code changed is not known: ${lot.worktree}/package.json cannot be read: ${words}`,
					'route: repair what that line names, then commit again',
				].join('\n'),
			})
		},
	)
})
