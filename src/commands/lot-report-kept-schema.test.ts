/**
 * `lot report --kept --json` against `lot-report-kept.schema.json`, version 1: a kept lot whose identity does not read,
 * no kept lot, and the refusal and usage exits with their branches; every document with no fault.
 */
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createBriefWorkspace } from '../../test/brief-workspace.ts'
import {
	jsonOrText,
	keptJsonOf,
	unkeepNextOf,
	writeKeepLine,
} from '../../test/keep-decision-workspace.ts'
import { addLotWithoutWorktree } from '../../test/lot-keep-workspace.ts'
import { lotReportKeptFaultsOf } from '../../test/lot-status-schema.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runLot } from './lot.ts'

import { describe, expect, it } from 'vitest'

import type { BriefWorkspace } from '../../test/brief-workspace.types.ts'

const NAME = '0001-repo-alpha'

type KeptRow = {
	title: string
	arrange: (workspace: BriefWorkspace) => void
	words: string[]
	exitCode: number
	json: unknown
}

const KEPT_ROWS: KeptRow[] = [
	{
		title: 'a kept lot whose identity.json does not read',
		arrange: (workspace) => {
			const lotFolder = addLotWithoutWorktree({ workspace, name: NAME, state: 'committed' })
			writeKeepLine({ lotFolder })
			rmSync(join(lotFolder, 'identity.json'), { force: true })
			writeFileSync(join(lotFolder, 'identity.json'), '{ not json\n')
		},
		words: ['--kept', '--json'],
		exitCode: 0,
		json: {
			schema: 1,
			lots: [
				{
					lot: NAME,
					state: 'damaged',
					kept: keptJsonOf(),
					worktree: 'unknown',
					branch: 'unknown',
					next: `repair identity.json by hand, then: ${unkeepNextOf(NAME)}`,
				},
			],
		},
	},
	{
		title: 'no kept lot',
		arrange: (workspace) => {
			addLotWithoutWorktree({ workspace, name: NAME, state: 'committed' })
		},
		words: ['--kept', '--json'],
		exitCode: 0,
		json: { schema: 1, lots: [] },
	},
	{
		title: '--kept 0001',
		arrange: (workspace) => {
			addLotWithoutWorktree({ workspace, name: NAME, state: 'committed' })
		},
		words: ['--kept', '0001', '--json'],
		exitCode: 2,
		json: { schema: 1, error: 'lot report --kept takes no id, not 0001', next: null },
	},
	{
		title: '--kept --nope',
		arrange: (workspace) => {
			addLotWithoutWorktree({ workspace, name: NAME, state: 'committed' })
		},
		words: ['--kept', '--nope', '--json'],
		exitCode: 2,
		json: {
			schema: 1,
			error: 'unknown option --nope',
			usage: expect.stringContaining('report --kept [--json]'),
			next: null,
		},
	},
]

describe('lot report --kept --json', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(KEPT_ROWS)(
		'$title -> exit and the document with version 1, no fault',
		({ arrange, words, exitCode, json }) => {
			const workspace = createBriefWorkspace()
			arrange(workspace)

			const result = runLot({ cwd: workspace.repository, argv: ['report', ...words] })
			const printed = jsonOrText(result.output)

			expect({
				exitCode: result.exitCode,
				json: printed,
				faults: lotReportKeptFaultsOf(printed),
			}).toEqual({ exitCode, json, faults: [] })
		},
	)
})
