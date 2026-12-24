/**
 * The cycle fixture of design RDB-1a as a real lot: `redBLotAt({ phase })` builds the lot's worktree up to a phase with
 * the real verbs (`tdd red` for phase 1), so each row starts from the ledger a lane would have.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { tddIn } from './carry-tdd-workspace.ts'
import {
	DEFAULT_RED_B_FILES,
	HELPER_FILE,
	HELPER_REVISION_REASON,
	HELPER_TOTAL_FOUR,
	HELPER_TOTAL_THREE,
	RED_B_GATE_CONFIG,
	SUM_FILE,
	SUM_RIGHT,
	SUM_WRONG,
} from './red-b-lot.constants.ts'
import { writeFiles } from './scratch-repository.ts'
import { createLotVitestPackage, reviseInStation } from './tdd-store-lot-package.ts'

import type { RedBFile, RedBLot, RedBLotParts } from './red-b-lot.types.ts'

/** The text of a test file: its extra imports, then one `it` per case. */
export function redBTestTextOf(file: RedBFile): string {
	return [
		"import { sum } from './sum.ts'",
		"import { expectedTotal } from '../test/sum-expect.ts'",
		"import { describe, expect, it } from 'vitest'",
		...(file.imports ?? []),
		"describe('sum', () => {",
		...file.cases.map(
			({ title, expectation }) =>
				`\tit('${title}', () => { ${expectation ?? 'expect(sum(1, 2)).toBe(expectedTotal())'} })`,
		),
		'})',
		'',
	].join('\n')
}

/** The RED-B lot at `phase`: 1 the red taken, 2 the implementer's `sum`, 3 the helper corrected. */
export async function redBLotAt(parts: RedBLotParts): Promise<RedBLot> {
	const { root, lot } = createLotVitestPackage({
		dialecte: RED_B_GATE_CONFIG,
		files: { [SUM_FILE]: SUM_WRONG, ...parts.baseFiles },
	})
	const files = parts.files ?? DEFAULT_RED_B_FILES
	writeFiles({
		root,
		files: {
			[HELPER_FILE]: HELPER_TOTAL_FOUR,
			...parts.headFiles,
			...Object.fromEntries(files.map((file) => [file.file, redBTestTextOf(file)])),
		},
	})
	const red = await tddIn({ cwd: root, argv: ['red'] })
	if (parts.phase >= 2) writeFileSync(join(root, SUM_FILE), parts.sumAtPhase2 ?? SUM_RIGHT)
	if (parts.phase >= 3)
		writeFiles({
			root,
			files: { [HELPER_FILE]: parts.helperAtPhase3 ?? HELPER_TOTAL_THREE, ...parts.phase3Files },
		})
	return { root, lot, phase1Output: red.output }
}

/** `tdd red` (with `extra` arguments) in the lot's worktree. */
export function redBRed(params: { root: string; extra?: string[] }) {
	return tddIn({ cwd: params.root, argv: ['red', ...(params.extra ?? [])] })
}

/** `tdd green` in the lot's worktree. */
export function redBGreen(root: string) {
	return tddIn({ cwd: root, argv: ['green'] })
}

/** The RED-B lot at `parts.phase` with `entries` declared revised in a test-writer station, as a lane declares them. */
export async function redBLotRevised(params: {
	parts: RedBLotParts
	entries: string[]
	reason?: string
}): Promise<RedBLot> {
	const lot = await redBLotAt(params.parts)
	await reviseInStation({
		root: lot.root,
		lot: lot.lot,
		entries: params.entries.map((entry) => ({
			case: entry,
			reason: params.reason ?? HELPER_REVISION_REASON,
		})),
	})
	return lot
}
