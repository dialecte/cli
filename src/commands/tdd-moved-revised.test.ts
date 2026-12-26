/**
 * A moved case whose test call was edited in the move: under a counted `revised` entry of its target it is judged as
 * any revised case (red on the base's production), with no red carried at a foreign production hash; with no revised
 * entry it is refused, as the call differs from the one the source's red froze.
 */
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import { createLotVitestPackage, reviseInStation } from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { RED_ON_BASE_FLAG, MOVED_CALL_DIFFERS } from '../lib/tdd/tdd.constants.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

const NOW = new Date('2026-12-25T12:00:00.000Z')
const STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
const DONE =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const SOURCE_LABEL = 'src/a.test.ts::add > one plus two → three'
const TARGET_LABEL = 'src/b.test.ts::add > one plus two → three'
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

/**
 * A lot's worktree whose base holds the stub production: `src/a.test.ts` proven red then green, moved to
 * `src/b.test.ts` with its test call edited, as `moved` declares; the target declared revised in a test-writer station
 * when `revised` is set.
 */
async function editedMovePackage(params: { revised: boolean }): Promise<string> {
	const { root, lot } = createLotVitestPackage({
		files: { 'src/add.ts': STUB },
		dialecte: { gate: { fast: [{ name: 'check', run: 'true' }] } },
	})
	writeFiles({ root, files: { 'src/a.test.ts': testText('expect(add(1, 2)).toBe(3)') } })
	await tdd({ cwd: root, argv: ['red'] })
	writeFileSync(join(root, 'src/add.ts'), DONE)
	await tdd({ cwd: root, argv: ['green'] })
	rmSync(join(root, 'src/a.test.ts'))
	writeFiles({
		root,
		files: {
			'src/b.test.ts': testText(EDITED_ASSERTION),
			'.dialecte/lot.json': JSON.stringify({
				moved: [{ from: SOURCE_LABEL, to: TARGET_LABEL, reason: MOVE_REASON }],
			}),
		},
	})
	if (params.revised)
		await reviseInStation({
			root,
			lot,
			entries: [{ case: TARGET_LABEL, reason: REVISION_REASON }],
		})
	return root
}

/** The lines of a red run that report a case. */
function caseLines(output: string): string[] {
	return output.split('\n').filter((line) => /^(red|refused|green|kept|revised) /.test(line))
}

// the lot workspaces stub XDG_STATE_HOME into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('a moved case edited in the move', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('its target declared revised, the source red proven → red judges it on the base, red on base at the base production, no carried red, no refusal', async () => {
		const root = await editedMovePackage({ revised: true })

		const red = await tdd({ cwd: root, argv: ['red'] })

		expect({ exitCode: red.exitCode, lines: caseLines(red.output) }).toEqual({
			exitCode: 0,
			lines: [
				`red      ${TARGET_LABEL}  not-implemented: not implemented: add  flags: ${RED_ON_BASE_FLAG}`,
			],
		})
	})

	it('its target with no revised entry → refused: the call differs from the one the source red froze', async () => {
		const root = await editedMovePackage({ revised: false })

		const red = await tdd({ cwd: root, argv: ['red'] })

		expect({ exitCode: red.exitCode, lines: caseLines(red.output) }).toEqual({
			exitCode: 1,
			lines: [
				`refused  ${TARGET_LABEL}  ${MOVED_CALL_DIFFERS.replace('{from}', () => SOURCE_LABEL)}`,
			],
		})
	})
})
