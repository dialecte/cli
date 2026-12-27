/**
 * `tdd green` over a moved case whose target is edited in the move: A's red is proven, A is moved to B (another file,
 * the call edited), B holds no red yet. A's file keeps another case (its red has no green: `leftFile`) or is deleted
 * (`leftChange`). With B declared `revised` and counted, A is no longer owed and only B's red is asked; with no
 * revision, a revision only in the lot file, or another case revised, green still owes A.
 */
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import {
	createLotVitestPackage,
	handToImplementer,
	reviseInStation,
} from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { GREEN_BALANCE_REASONS } from '../lib/tdd/green-books.constants.ts'
import {
	NO_RED_RECEIPT,
	UNVERIFIED_REVISION_LINE,
	UNVERIFIED_WHY,
} from '../lib/tdd/tdd.constants.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

const NOW = new Date('2026-12-25T12:00:00.000Z')
const STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
const DONE =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const SOURCE_LABEL = 'src/a.test.ts::add > one plus two → three'
const TARGET_LABEL = 'src/b.test.ts::add > one plus two → three'
// the other case `src/a.test.ts` holds once A moved
const UNRELATED_LABEL = 'src/a.test.ts::add > two plus two → three'
const REVISION_REASON = 'the review asked for a second assertion'
const MOVE_REASON = 'a split'
const EDITED_ASSERTION = 'expect(add(1, 2)).toBe(3); expect(add(0, 0)).toBe(0)'

/** A test file of one case whose test call holds `assertion`. */
function testText(assertion: string): string {
	return [
		"import { add } from './add.ts'",
		"import { describe, expect, it } from 'vitest'",
		"describe('add', () => {",
		`\tit('one plus two → three', () => { ${assertion} })`,
		'})',
		'',
	].join('\n')
}

function tdd(params: { cwd: string; argv: string[] }) {
	return runTdd({ cwd: params.cwd, argv: params.argv, now: () => NOW })
}

/** The lines of a green run that report the moved source or its target. */
function movedCaseLines(output: string): string[] {
	return output
		.split('\n')
		.filter((line) => line.includes(SOURCE_LABEL) || line.includes(TARGET_LABEL))
}

/** What `src/a.test.ts` is once A moved: it keeps another case, or it is deleted. */
type SourceFile = 'keeps-another-case' | 'deleted'

/** The revision declared: B counted (a store line), B in the lot file only, an unrelated case counted, or none. */
type Revision = 'target' | 'target-declared-only' | 'unrelated' | 'none'

/**
 * A lot's worktree whose base holds the stub production: `src/a.test.ts` proven red, moved to `src/b.test.ts` with its
 * test call edited, `src/a.test.ts` then holding another case or deleted as `source` says, the production now done;
 * the revision of `revision` declared. B has no red.
 */
async function movedPackage(params: { source: SourceFile; revision: Revision }): Promise<string> {
	const { root, lot } = createLotVitestPackage({
		files: { 'src/add.ts': STUB },
		dialecte: { gate: { fast: [{ name: 'check', run: 'true' }] } },
	})
	writeFiles({ root, files: { 'src/a.test.ts': testText('expect(add(1, 2)).toBe(3)') } })
	await tdd({ cwd: root, argv: ['red'] })
	writeFiles({
		root,
		files: {
			'src/b.test.ts': testText(EDITED_ASSERTION),
			'.dialecte/lot.json': JSON.stringify({
				moved: [{ from: SOURCE_LABEL, to: TARGET_LABEL, reason: MOVE_REASON }],
				// declared in the lot file with no revision line in the store: never counted
				...(params.revision === 'target-declared-only' && {
					revised: [{ case: TARGET_LABEL, reason: REVISION_REASON }],
				}),
			}),
		},
	})
	if (params.source === 'deleted') rmSync(join(root, 'src/a.test.ts'))
	else
		writeFiles({
			root,
			files: {
				'src/a.test.ts': testText('expect(add(2, 2)).toBe(4)').replace(
					'one plus two',
					'two plus two',
				),
			},
		})
	if (params.revision === 'target' || params.revision === 'unrelated')
		await reviseInStation({
			root,
			lot,
			entries: [
				{
					case: params.revision === 'target' ? TARGET_LABEL : UNRELATED_LABEL,
					reason: REVISION_REASON,
				},
			],
		})
	await handToImplementer({ root })
	writeFileSync(join(root, 'src/add.ts'), DONE)
	return root
}

// the lot workspaces stub XDG_STATE_HOME into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe(
	'tdd green over a moved case whose target is edited',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each([
			{
				title:
					'A red, moved to B in another file, B declared revised with no red of B → green no longer owes A: only the red of B is asked',
				source: 'keeps-another-case' as const,
				revision: 'target' as const,
				lines: [`refused  ${TARGET_LABEL}  ${NO_RED_RECEIPT}`],
			},
			{
				title:
					'A red, moved to B in another file, B not declared revised with no red of B → green asks the red of B and still owes A',
				source: 'keeps-another-case' as const,
				revision: 'none' as const,
				lines: [
					`refused  ${TARGET_LABEL}  ${NO_RED_RECEIPT}`,
					`refused  ${SOURCE_LABEL}  ${GREEN_BALANCE_REASONS.leftFile}`,
				],
			},
			{
				title:
					'A red, moved to B, B declared revised in the lot file with no revision line in the store → green asks the red of B, naming the missing revision line, and still owes A',
				source: 'keeps-another-case' as const,
				revision: 'target-declared-only' as const,
				lines: [
					`refused  ${TARGET_LABEL}  ${NO_RED_RECEIPT}  ${fillMessage({ template: UNVERIFIED_REVISION_LINE, values: { why: UNVERIFIED_WHY.noRevisionLine } })}`,
					`refused  ${SOURCE_LABEL}  ${GREEN_BALANCE_REASONS.leftFile}`,
				],
			},
			{
				title:
					'A red, moved to B, an unrelated case revised and not B → green asks the red of B and still owes A',
				source: 'keeps-another-case' as const,
				revision: 'unrelated' as const,
				lines: [
					`refused  ${TARGET_LABEL}  ${NO_RED_RECEIPT}`,
					`refused  ${SOURCE_LABEL}  ${GREEN_BALANCE_REASONS.leftFile}`,
				],
			},
			{
				title:
					'A red, moved to B, the file of A deleted, B declared revised with no red of B → green no longer owes A: only the red of B is asked',
				source: 'deleted' as const,
				revision: 'target' as const,
				lines: [`refused  ${TARGET_LABEL}  ${NO_RED_RECEIPT}`],
			},
			{
				title:
					'A red, moved to B, the file of A deleted, B not declared revised with no red of B → green asks the red of B and still owes A',
				source: 'deleted' as const,
				revision: 'none' as const,
				lines: [
					`refused  ${TARGET_LABEL}  ${NO_RED_RECEIPT}`,
					`refused  ${SOURCE_LABEL}  ${GREEN_BALANCE_REASONS.leftChange}`,
				],
			},
		])('$title', async ({ source, revision, lines }) => {
			const root = await movedPackage({ source, revision })

			const green = await tdd({ cwd: root, argv: ['green'] })

			expect(movedCaseLines(green.output)).toEqual(lines)
		})
	},
)
