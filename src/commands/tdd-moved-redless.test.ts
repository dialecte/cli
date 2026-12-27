/**
 * `tdd red` over a moved case whose sources hold no red, or hold one the target does not take: a source with no red, or
 * a red at another call, is skipped under a target that needs none (revised, or holding its own verified accept); the
 * dependency and own-code checks are never bypassed; a file entry whose earlier file holds no red leaves the case a new
 * case.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { A4B_ACCEPT_AT, A4B_ACCEPTED_AT, A4B_REFUSED_AT } from '../../test/retire-lot.constants.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import {
	handToImplementer,
	personAcceptIn,
	reviseInStation,
} from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { GREEN_BALANCE_REASONS } from '../lib/tdd/green-books.constants.ts'
import { MOVED_OWN_CODE_DIFFERS, RED_ON_BASE_FLAG } from '../lib/tdd/tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RebuiltLot } from '../../test/carry-tdd-workspace.types.ts'
import type { LotMovedEntry } from '../lib/tdd/tdd.types.ts'

const STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
const DONE =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const TITLE = 'one plus two → three'
const CALL = 'expect(add(1, 2)).toBe(3)'
const EDITED_CALL = 'expect(add(1, 2)).toBe(3); expect(add(0, 0)).toBe(0)'
const WEAK_CALL = "expect(typeof add).toBe('function')"
const NEW_CALL = 'expect(add(2, 2)).toBe(4)'
const A_LABEL = `src/a.test.ts::add > ${TITLE}`
const B_LABEL = `src/b.test.ts::add > ${TITLE}`
const C_LABEL = `src/c.test.ts::add > ${TITLE}`
const M_LABEL = `src/m.test.ts::add > ${TITLE}`
const REVISION_REASON = 'the review asked for a second assertion'
const ACCEPT_REASON = 'it holds on the base already'
const MOVE_REASON = 'a split'

/** A test file of one case in `describe('add')`, its call `call`, `extra` lines before the describe. */
function testText(params: { call: string; extra?: string }): string {
	return [
		"import { add } from './add.ts'",
		"import { describe, expect, it } from 'vitest'",
		...(params.extra === undefined ? [] : [params.extra]),
		"describe('add', () => {",
		`\tit('${TITLE}', () => { ${params.call} })`,
		'})',
		'',
	].join('\n')
}

/** A real lot whose base holds `production` as `src/add.ts`; its worktree runs the cases. */
function lotOf(production: string, base: Record<string, string> = {}): Promise<RebuiltLot> {
	return rebuiltLot({
		committed: { 'src/add.ts': production, ...base },
		source: { canned: true },
		rebuilt: {},
		from: false,
	})
}

/** A file the base holds, of a case that is none of the moved ones and passes on every production. */
const BASE_A_FILE = testText({ call: WEAK_CALL }).replace(TITLE, 'a base case')

/** The lot file of the worktree with its `moved` list set to `moved`, every other key kept. */
function declareMoved(params: { root: string; moved: LotMovedEntry[] }): void {
	const lotFile = join(params.root, '.dialecte/lot.json')
	const declared = existsSync(lotFile)
		? (JSON.parse(readFileSync(lotFile, 'utf8')) as Record<string, unknown>)
		: {}
	writeFileSync(lotFile, JSON.stringify({ ...declared, moved: params.moved }))
}

function moveOf(params: { from: string; to: string }): LotMovedEntry {
	return { ...params, reason: MOVE_REASON }
}

/** The case lines of a red run, each as its kind, its label and its detail. */
function verdictsOf(output: string): Array<{ kind: string; label: string; detail: string }> {
	return output
		.split('\n')
		.filter((line) => /^(red|refused|green|kept|revised|accepted|unchanged) /.test(line))
		.flatMap((line) => {
			const parsed = /^(\S+)\s+(.+?) {2}(.*)$/.exec(line)
			return parsed ? [{ kind: parsed[1], label: parsed[2], detail: parsed[3] }] : []
		})
}

/** The `red on base` verdict of a revised case: its kind and label, the flag in its detail. */
function redOnBaseOf(label: string) {
	return { kind: 'red', label, detail: expect.stringContaining(RED_ON_BASE_FLAG) }
}

// the lot workspaces stub XDG_STATE_HOME into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe(
	'tdd red, a moved case whose sources need no red',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('A red then B never run then C, entries A->M and M->C, C edited under lot revised → red on base for C, no MOVED_NO_RED', async () => {
			const lot = await lotOf(STUB)
			const root = lot.worktree
			writeFiles({ root, files: { 'src/a.test.ts': testText({ call: CALL }) } })
			await tddIn({ cwd: root, argv: ['red'] })
			rmSync(join(root, 'src/a.test.ts'))
			writeFiles({ root, files: { 'src/c.test.ts': testText({ call: EDITED_CALL }) } })
			declareMoved({
				root,
				moved: [moveOf({ from: A_LABEL, to: M_LABEL }), moveOf({ from: M_LABEL, to: C_LABEL })],
			})
			await reviseInStation({
				root,
				lot: { name: basename(lot.lotFolder) },
				entries: [{ case: C_LABEL, reason: REVISION_REASON }],
			})
			await handToImplementer({ root })
			writeFileSync(join(root, 'src/add.ts'), DONE)

			const red = await tddIn({ cwd: root, argv: ['red'] })

			expect(verdictsOf(red.output)).toEqual([redOnBaseOf(C_LABEL)])
		})

		it('A accept-only, entry A->C, C edited under lot revised → red on base for C', async () => {
			const lot = await lotOf(STUB)
			const root = lot.worktree
			writeFiles({ root, files: { 'src/a.test.ts': testText({ call: WEAK_CALL }) } })
			await tddIn({ cwd: root, argv: ['red'], now: A4B_REFUSED_AT })
			await lotCommand({ cwd: root, argv: ['accept', A_LABEL, ACCEPT_REASON], now: A4B_ACCEPT_AT })
			await tddIn({ cwd: root, argv: ['red'], now: A4B_ACCEPTED_AT })
			rmSync(join(root, 'src/a.test.ts'))
			writeFiles({ root, files: { 'src/c.test.ts': testText({ call: CALL }) } })
			declareMoved({ root, moved: [moveOf({ from: A_LABEL, to: C_LABEL })] })
			await reviseInStation({
				root,
				lot: { name: basename(lot.lotFolder) },
				entries: [{ case: C_LABEL, reason: REVISION_REASON }],
			})
			await handToImplementer({ root })
			writeFileSync(join(root, 'src/add.ts'), DONE)

			const red = await tddIn({ cwd: root, argv: ['red'] })

			expect(verdictsOf(red.output)).toEqual([redOnBaseOf(C_LABEL)])
		})

		it('A red-less, entry A->C, C holding its own verified accept → C is accepted, not refused', async () => {
			const lot = await lotOf(STUB, { 'src/a.test.ts': BASE_A_FILE })
			const root = lot.worktree
			rmSync(join(root, 'src/a.test.ts'))
			writeFiles({ root, files: { 'src/c.test.ts': testText({ call: WEAK_CALL }) } })
			await tddIn({ cwd: root, argv: ['red'], now: A4B_REFUSED_AT })
			await lotCommand({ cwd: root, argv: ['accept', C_LABEL, ACCEPT_REASON], now: A4B_ACCEPT_AT })
			declareMoved({ root, moved: [moveOf({ from: A_LABEL, to: C_LABEL })] })

			const red = await tddIn({ cwd: root, argv: ['red'] })

			expect(verdictsOf(red.output).map(({ kind, label }) => ({ kind, label }))).toEqual([
				{ kind: 'accepted', label: C_LABEL },
			])
		})
	},
)

/**
 * A lot whose A case was proven red on the stub production, A's file deleted, the production done, then C holding A's
 * call under another name plus a top-level statement A's file did not hold; the entry A->C is declared and C is
 * declared `how` (a person's accept, or revised in a test-writer station).
 */
async function ownCodeLot(params: { how: 'accepted' | 'revised' }): Promise<string> {
	const lot = await lotOf(STUB)
	const root = lot.worktree
	writeFiles({ root, files: { 'src/a.test.ts': testText({ call: CALL }) } })
	await tddIn({ cwd: root, argv: ['red'] })
	rmSync(join(root, 'src/a.test.ts'))
	writeFiles({
		root,
		files: { 'src/c.test.ts': testText({ call: CALL, extra: 'const EXTRA = 2' }) },
	})
	declareMoved({ root, moved: [moveOf({ from: A_LABEL, to: C_LABEL })] })
	if (params.how === 'revised')
		await reviseInStation({
			root,
			lot: { name: basename(lot.lotFolder) },
			entries: [{ case: C_LABEL, reason: REVISION_REASON }],
		})
	else {
		const exitCode = await personAcceptIn({ lot, testCase: C_LABEL, reason: ACCEPT_REASON })
		if (exitCode !== 0) throw new Error(`the person accept of ${C_LABEL} failed (${exitCode})`)
	}
	await handToImplementer({ root })
	writeFileSync(join(root, 'src/add.ts'), DONE)
	return root
}

describe(
	'tdd red, a source red at another call under a target holding its own accept',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('A red at another call than C, C holding its own verified accept → C is accepted (skip), the red of A stays owed', async () => {
			const lot = await lotOf(STUB)
			const root = lot.worktree
			writeFiles({
				root,
				files: {
					'src/a.test.ts': testText({ call: CALL }),
					'src/c.test.ts': testText({ call: WEAK_CALL }),
				},
			})
			await tddIn({ cwd: root, argv: ['red'], now: A4B_REFUSED_AT })
			await lotCommand({ cwd: root, argv: ['accept', C_LABEL, ACCEPT_REASON], now: A4B_ACCEPT_AT })
			rmSync(join(root, 'src/a.test.ts'))
			declareMoved({ root, moved: [moveOf({ from: A_LABEL, to: C_LABEL })] })

			const red = await tddIn({ cwd: root, argv: ['red'] })
			writeFileSync(join(root, 'src/add.ts'), DONE)
			const green = await tddIn({ cwd: root, argv: ['green'] })

			expect({
				accepted: verdictsOf(red.output)
					.filter(({ label }) => label === C_LABEL)
					.map(({ kind }) => kind),
				owed: green.output.split('\n').filter((line) => line.includes(A_LABEL)),
			}).toEqual({
				accepted: ['accepted'],
				owed: [`refused  ${A_LABEL}  ${GREEN_BALANCE_REASONS.leftChange}`],
			})
		})
	},
)

describe(
	'tdd red, the checks a moved source carries are never bypassed',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each([
			{
				title:
					'A red, same call, C holds other own code, C holds its own verified accept → refused naming the own-code difference',
				how: 'accepted' as const,
			},
			{
				title:
					'A red, same call, C holds other own code, C declared revised → refused naming the own-code difference',
				how: 'revised' as const,
			},
		])('$title', async ({ how }) => {
			const root = await ownCodeLot({ how })

			const red = await tddIn({ cwd: root, argv: ['red'] })

			expect(verdictsOf(red.output)).toEqual([
				{
					kind: 'refused',
					label: C_LABEL,
					detail: MOVED_OWN_CODE_DIFFERS.replace('{from}', () => A_LABEL).replace(
						'{statement}',
						() => 'const EXTRA = 2',
					),
				},
			])
		})
	},
)

describe(
	'tdd red, a file entry whose earlier file holds no red',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('the earlier file holds no red of the case, the case passes → judged as a new case (it ran green), not refused for a missing red', async () => {
			const lot = await lotOf(DONE, { 'src/a.test.ts': BASE_A_FILE })
			const root = lot.worktree
			rmSync(join(root, 'src/a.test.ts'))
			writeFiles({ root, files: { 'src/b.test.ts': testText({ call: NEW_CALL }) } })
			declareMoved({ root, moved: [moveOf({ from: 'src/a.test.ts', to: 'src/b.test.ts' })] })

			const red = await tddIn({ cwd: root, argv: ['red'] })

			expect(verdictsOf(red.output)).toEqual([
				{ kind: 'refused', label: B_LABEL, detail: expect.stringMatching(/^it ran green/) },
			])
		})
	},
)
