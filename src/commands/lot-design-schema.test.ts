import { DECLARED_GLOB } from '../../test/design-workspace.constants.ts'
import { design, designLot, saveReadyVerdict, saveVerdict } from '../../test/design-workspace.ts'
import { lotDesignFaultsOf } from '../../test/lot-status-schema.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

/**
 * `lot design <id> --json` against `lot-design.schema.json`, version 1: the standing nested as `design` with the
 * reviews' `verdict`, for a lot needing no design, one missing, one unapproved with a READY and a NOT READY review and
 * one approved, and the error branch of an unknown id; every document with no fault.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { DesignLot } from '../../test/design-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type DesignRow = {
	title: string
	arrange: () => { lot: DesignLot; words: string[] }
	exitCode: number
	json: unknown
}

/** A declared lot with its design recorded: the reviews are saved by the row. */
function recordedLot(): DesignLot {
	const lot = designLot({ declared: true })
	design({ lot, words: ['--from', lot.designFile] })
	return lot
}

const DESIGN_ROWS: DesignRow[] = [
	{
		title: 'a lot needing no design',
		arrange: () => ({ lot: designLot(), words: ['--json'] }),
		exitCode: 0,
		json: {
			schema: 1,
			design: { required: false, reasons: [], state: 'not-required', by: null, uncovered: [] },
			verdict: null,
		},
	},
	{
		title: 'a declared area, nothing recorded',
		arrange: () => ({ lot: designLot({ declared: true }), words: ['--json'] }),
		exitCode: 0,
		json: {
			schema: 1,
			design: {
				required: true,
				reasons: [{ kind: 'shared', glob: DECLARED_GLOB, path: 'src' }],
				state: 'missing',
				by: null,
				uncovered: [],
			},
			verdict: null,
		},
	},
	{
		title: 'recorded, a READY review',
		arrange: () => {
			const lot = recordedLot()
			saveReadyVerdict({ designFile: lot.designFile })
			return { lot, words: ['--json'] }
		},
		exitCode: 0,
		json: {
			schema: 1,
			design: {
				required: true,
				reasons: [{ kind: 'shared', glob: DECLARED_GLOB, path: 'src' }],
				state: 'unapproved',
				by: null,
				uncovered: [],
			},
			verdict: { state: 'ready', files: ['critic-1.md'] },
		},
	},
	{
		title: 'recorded, a NOT READY review',
		arrange: () => {
			const lot = recordedLot()
			saveVerdict({
				designFile: lot.designFile,
				name: 'critic-2.md',
				verdict: 'Verdict: NOT READY',
			})
			return { lot, words: ['--json'] }
		},
		exitCode: 0,
		json: {
			schema: 1,
			design: {
				required: true,
				reasons: [{ kind: 'shared', glob: DECLARED_GLOB, path: 'src' }],
				state: 'unapproved',
				by: null,
				uncovered: [],
			},
			verdict: { state: 'blocked', files: ['critic-2.md'] },
		},
	},
	{
		title: 'approved',
		arrange: () => {
			const lot = recordedLot()
			saveReadyVerdict({ designFile: lot.designFile })
			design({ lot, words: ['--approve', '--by', 'person-a'] })
			return { lot, words: ['--json'] }
		},
		exitCode: 0,
		json: {
			schema: 1,
			design: {
				required: true,
				reasons: [{ kind: 'shared', glob: DECLARED_GLOB, path: 'src' }],
				state: 'approved',
				by: 'person',
				uncovered: [],
			},
			verdict: null,
		},
	},
	{
		title: 'an unknown id',
		arrange: () => ({ lot: { ...designLot(), name: 'absent' }, words: ['--json'] }),
		exitCode: 2,
		json: { schema: 1, error: 'no lot absent', next: null },
	},
]

describe('lot design --json', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(DESIGN_ROWS)(
		'$title -> exit and the document with version 1, no fault',
		({ arrange, exitCode, json }) => {
			const { lot, words } = arrange()

			const result = design({ lot, words })
			const printed: unknown = JSON.parse(result.output)

			expect({
				exitCode: result.exitCode,
				json: printed,
				faults: lotDesignFaultsOf(printed),
			}).toEqual({ exitCode, json, faults: [] })
		},
	)
})
