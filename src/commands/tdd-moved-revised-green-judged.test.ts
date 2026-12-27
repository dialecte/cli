/**
 * A moved source is retired per target, and only through a target this green judges (it ran, it is not skipped, the
 * command line targets it): a skipped target, or a named run that does not target it, keeps the source owed; for the
 * file form each case of the source file is retired only by its own judged target.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { writeFiles } from '../../test/scratch-repository.ts'
import {
	acceptOnEvidence,
	createLotVitestPackage,
	handToImplementer,
	reviseInStation,
} from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { GREEN_BALANCE_REASONS } from '../lib/tdd/green-books.constants.ts'
import { FROZEN_AFTER_RED, NO_RED_RECEIPT } from '../lib/tdd/tdd.constants.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

const NOW = new Date('2026-12-25T12:00:00.000Z')
const STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
const DONE =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const REVISION_REASON = 'the review asked for a second assertion'
const MOVE_REASON = 'a split'
const EDITED_ASSERTION = 'expect(add(1, 2)).toBe(3); expect(add(0, 0)).toBe(0)'
const X_TITLE = 'one plus two → three'
const Y_TITLE = 'two plus two → four'
const X_CALL = 'expect(add(1, 2)).toBe(3)'
const Y_CALL = 'expect(add(2, 2)).toBe(4)'
const SOURCE_LABEL = `src/a.test.ts::add > ${X_TITLE}`
const TARGET_LABEL = `src/b.test.ts::add > ${X_TITLE}`
const X_LABEL = `src/f2.test.ts::add > ${X_TITLE}`
const Y_LABEL = `src/f1.test.ts::add > ${Y_TITLE}`
// the source case of the file form: X in the file moved away
const F1_X_LABEL = `src/f1.test.ts::add > ${X_TITLE}`
// a second, plain case of B's file, the only case a named run targets there
const Z_TITLE = 'three plus three → six'
const Z_CALL = 'expect(add(3, 3)).toBe(6)'
const Z_LABEL = `src/b.test.ts::add > ${Z_TITLE}`

/** A test file of the cases `cases` (title, test call, skipped or not), in one describe. */
function testText(cases: { title: string; assertion: string; skipped?: boolean }[]): string {
	return [
		"import { add } from './add.ts'",
		"import { describe, expect, it } from 'vitest'",
		"describe('add', () => {",
		...cases.map(
			({ title, assertion, skipped }) =>
				`\tit${skipped ? '.skip' : ''}('${title}', () => { ${assertion} })`,
		),
		'})',
		'',
	].join('\n')
}

function tdd(params: { cwd: string; argv: string[] }) {
	return runTdd({ cwd: params.cwd, argv: params.argv, now: () => NOW })
}

/** The lines of a green run that report one of `labels`. */
function linesOf(params: { output: string; labels: string[] }): string[] {
	return params.output
		.split('\n')
		.filter((line) => params.labels.some((label) => line.includes(label)))
}

/**
 * A lot's worktree whose base holds the stub production: `src/a.test.ts` proven red, then moved to `src/b.test.ts` with
 * its test call edited (skipped when `skipped` is set), `src/a.test.ts` keeping another case, the production done, B
 * declared revised (counted). B has no red.
 */
async function movedCasePackage(params: {
	skipped: boolean
	extraCase?: boolean
}): Promise<string> {
	const { root, lot } = createLotVitestPackage({
		files: { 'src/add.ts': STUB },
		dialecte: { gate: { fast: [{ name: 'check', run: 'true' }] } },
	})
	writeFiles({
		root,
		files: { 'src/a.test.ts': testText([{ title: X_TITLE, assertion: X_CALL }]) },
	})
	await tdd({ cwd: root, argv: ['red'] })
	writeFiles({
		root,
		files: {
			'src/a.test.ts': testText([{ title: Y_TITLE, assertion: Y_CALL }]),
			'src/b.test.ts': testText([
				{ title: X_TITLE, assertion: EDITED_ASSERTION, skipped: params.skipped },
				...(params.extraCase ? [{ title: Z_TITLE, assertion: Z_CALL }] : []),
			]),
			'.dialecte/lot.json': JSON.stringify({
				moved: [{ from: SOURCE_LABEL, to: TARGET_LABEL, reason: MOVE_REASON }],
			}),
		},
	})
	await reviseInStation({ root, lot, entries: [{ case: TARGET_LABEL, reason: REVISION_REASON }] })
	await handToImplementer({ root })
	writeFileSync(join(root, 'src/add.ts'), DONE)
	return root
}

/**
 * A lot's worktree whose base holds the stub production: `src/f1.test.ts` holds X and Y, both proven red; the lot moves
 * the file to `src/f2.test.ts`, which keeps X with its call edited and drops Y; `src/f1.test.ts` is deleted, the
 * production done; X declared revised (counted) when `revised` is set. X has no red.
 */
async function movedFilePackage(params: { revised: boolean }): Promise<string> {
	const { root, lot } = createLotVitestPackage({
		files: { 'src/add.ts': STUB },
		dialecte: { gate: { fast: [{ name: 'check', run: 'true' }] } },
	})
	writeFiles({
		root,
		files: {
			'src/f1.test.ts': testText([
				{ title: X_TITLE, assertion: X_CALL },
				{ title: Y_TITLE, assertion: Y_CALL },
			]),
		},
	})
	await tdd({ cwd: root, argv: ['red'] })
	rmSync(join(root, 'src/f1.test.ts'))
	writeFiles({
		root,
		files: {
			'src/f2.test.ts': testText([{ title: X_TITLE, assertion: EDITED_ASSERTION }]),
			'.dialecte/lot.json': JSON.stringify({
				moved: [{ from: 'src/f1.test.ts', to: 'src/f2.test.ts', reason: MOVE_REASON }],
			}),
		},
	})
	if (params.revised)
		await reviseInStation({ root, lot, entries: [{ case: X_LABEL, reason: REVISION_REASON }] })
	await handToImplementer({ root })
	writeFileSync(join(root, 'src/add.ts'), DONE)
	return root
}

/**
 * The worktree of `movedFilePackage` with X revised (counted), but `src/f2.test.ts` writes X as `it.skip`: the target
 * is judged by nothing.
 */
async function skippedFilePackage(): Promise<string> {
	const { root, lot } = createLotVitestPackage({
		files: { 'src/add.ts': STUB },
		dialecte: { gate: { fast: [{ name: 'check', run: 'true' }] } },
	})
	writeFiles({
		root,
		files: {
			'src/f1.test.ts': testText([
				{ title: X_TITLE, assertion: X_CALL },
				{ title: Y_TITLE, assertion: Y_CALL },
			]),
		},
	})
	await tdd({ cwd: root, argv: ['red'] })
	rmSync(join(root, 'src/f1.test.ts'))
	writeFiles({
		root,
		files: {
			'src/f2.test.ts': testText([{ title: X_TITLE, assertion: EDITED_ASSERTION, skipped: true }]),
			'.dialecte/lot.json': JSON.stringify({
				moved: [{ from: 'src/f1.test.ts', to: 'src/f2.test.ts', reason: MOVE_REASON }],
			}),
		},
	})
	await reviseInStation({ root, lot, entries: [{ case: X_LABEL, reason: REVISION_REASON }] })
	await handToImplementer({ root })
	writeFileSync(join(root, 'src/add.ts'), DONE)
	return root
}

const WEAK_CALL = "expect(typeof add).toBe('function')"
const PROOF_TARGET_LABEL = `src/c.test.ts::add > ${X_TITLE}`
const BASE_ACCEPT_REASON = 'guard of existing behaviour: it passes on the lot base'

/** Adds the `moved` entry of A to C to the lot file, keeping what it holds. */
function declareMoveToC(root: string): void {
	const lotFile = join(root, '.dialecte/lot.json')
	const declared = existsSync(lotFile)
		? (JSON.parse(readFileSync(lotFile, 'utf8')) as Record<string, unknown>)
		: {}
	writeFileSync(
		lotFile,
		JSON.stringify({
			...declared,
			moved: [{ from: SOURCE_LABEL, to: PROOF_TARGET_LABEL, reason: MOVE_REASON }],
		}),
	)
}

/**
 * A's red proven on the stub production; C (`src/c.test.ts`, a weak call that also passes on the base) then holds an
 * accepted proof at its hash (`tdd red` refuses it as passing on the base, the agent accept, `tdd red` again). A moves
 * to C, `src/a.test.ts` keeps another case, C is declared revised (counted), the production is done.
 */
async function acceptedTargetPackage(): Promise<string> {
	const { root, lot } = createLotVitestPackage({
		files: { 'src/add.ts': STUB },
		dialecte: { gate: { fast: [{ name: 'check', run: 'true' }] } },
	})
	writeFiles({
		root,
		files: { 'src/a.test.ts': testText([{ title: X_TITLE, assertion: X_CALL }]) },
	})
	await tdd({ cwd: root, argv: ['red'] })
	writeFiles({
		root,
		files: { 'src/c.test.ts': testText([{ title: X_TITLE, assertion: WEAK_CALL }]) },
	})
	await tdd({ cwd: root, argv: ['red'] })
	await acceptOnEvidence({
		root,
		testCase: PROOF_TARGET_LABEL,
		reason: BASE_ACCEPT_REASON,
		now: NOW,
	})
	await tdd({ cwd: root, argv: ['red'] })
	writeFiles({
		root,
		files: { 'src/a.test.ts': testText([{ title: Y_TITLE, assertion: Y_CALL }]) },
	})
	declareMoveToC(root)
	await reviseInStation({
		root,
		lot,
		entries: [{ case: PROOF_TARGET_LABEL, reason: REVISION_REASON }],
	})
	await handToImplementer({ root })
	writeFileSync(join(root, 'src/add.ts'), DONE)
	return root
}

/**
 * The base holds `src/c.test.ts` with the weak case C. A's red is proven while another case is added to that file, so
 * C holds an `unchanged` receipt. A moves to C, `src/a.test.ts` keeps another case, C is declared revised (counted),
 * the production is done.
 */
async function unchangedTargetPackage(): Promise<string> {
	const { root, lot } = createLotVitestPackage({
		files: {
			'src/add.ts': STUB,
			'src/c.test.ts': testText([{ title: X_TITLE, assertion: WEAK_CALL }]),
		},
		dialecte: { gate: { fast: [{ name: 'check', run: 'true' }] } },
	})
	writeFiles({
		root,
		files: {
			'src/a.test.ts': testText([{ title: X_TITLE, assertion: X_CALL }]),
			'src/c.test.ts': testText([
				{ title: X_TITLE, assertion: WEAK_CALL },
				{ title: Z_TITLE, assertion: Z_CALL },
			]),
		},
	})
	await tdd({ cwd: root, argv: ['red'] })
	writeFiles({
		root,
		files: { 'src/a.test.ts': testText([{ title: Y_TITLE, assertion: Y_CALL }]) },
	})
	declareMoveToC(root)
	await reviseInStation({
		root,
		lot,
		entries: [{ case: PROOF_TARGET_LABEL, reason: REVISION_REASON }],
	})
	await handToImplementer({ root })
	writeFileSync(join(root, 'src/add.ts'), DONE)
	return root
}

/**
 * The staging of `unchangedTargetPackage`, but when A moves the call of C is edited too: C's current hash differs from
 * the hash of its `unchanged` receipt.
 */
async function editedUnchangedTargetPackage(): Promise<string> {
	const { root, lot } = createLotVitestPackage({
		files: {
			'src/add.ts': STUB,
			'src/c.test.ts': testText([{ title: X_TITLE, assertion: WEAK_CALL }]),
		},
		dialecte: { gate: { fast: [{ name: 'check', run: 'true' }] } },
	})
	writeFiles({
		root,
		files: {
			'src/a.test.ts': testText([{ title: X_TITLE, assertion: X_CALL }]),
			'src/c.test.ts': testText([
				{ title: X_TITLE, assertion: WEAK_CALL },
				{ title: Z_TITLE, assertion: Z_CALL },
			]),
		},
	})
	await tdd({ cwd: root, argv: ['red'] })
	writeFiles({
		root,
		files: {
			'src/a.test.ts': testText([{ title: Y_TITLE, assertion: Y_CALL }]),
			'src/c.test.ts': testText([
				{ title: X_TITLE, assertion: EDITED_ASSERTION },
				{ title: Z_TITLE, assertion: Z_CALL },
			]),
		},
	})
	declareMoveToC(root)
	await reviseInStation({
		root,
		lot,
		entries: [{ case: PROOF_TARGET_LABEL, reason: REVISION_REASON }],
	})
	await handToImplementer({ root })
	writeFileSync(join(root, 'src/add.ts'), DONE)
	return root
}

describe(
	'tdd green keeps a moved source owed when its revised target already holds a proof',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it.each([
			{
				title:
					'A red, moved to C, C revised and holding an accepted proof at its hash → green passes C on its own proof and still owes A',
				stage: acceptedTargetPackage,
				status: 'accepted',
			},
			{
				title:
					'A red, moved to C, C revised and holding an unchanged receipt → green passes C on its own proof and still owes A',
				stage: unchangedTargetPackage,
				status: 'unchanged',
			},
		])('$title', async ({ stage, status }) => {
			const root = await stage()

			const green = await tdd({ cwd: root, argv: ['green'] })

			expect(linesOf({ output: green.output, labels: [SOURCE_LABEL, PROOF_TARGET_LABEL] })).toEqual(
				[
					`${status}  ${PROOF_TARGET_LABEL}`,
					`refused  ${SOURCE_LABEL}  ${GREEN_BALANCE_REASONS.leftFile}`,
				],
			)
		})

		it('A red, moved to C, C revised and holding an unchanged receipt of another hash, its call edited → green asks the own red of C and retires A', async () => {
			const root = await editedUnchangedTargetPackage()

			const green = await tdd({ cwd: root, argv: ['green'] })

			expect(linesOf({ output: green.output, labels: [SOURCE_LABEL, PROOF_TARGET_LABEL] })).toEqual(
				[`refused  ${PROOF_TARGET_LABEL}  ${FROZEN_AFTER_RED}`],
			)
		})
	},
)

// the lot workspaces stub XDG_STATE_HOME into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe(
	'tdd green retires a moved source only through a target it judges',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('A red, moved to B declared revised, B skipped → green still owes A and says nothing of B', async () => {
			const root = await movedCasePackage({ skipped: true })

			const green = await tdd({ cwd: root, argv: ['green'] })

			expect(linesOf({ output: green.output, labels: [SOURCE_LABEL, TARGET_LABEL] })).toEqual([
				`refused  ${SOURCE_LABEL}  ${GREEN_BALANCE_REASONS.leftFile}`,
			])
		})

		it('A red, moved to B declared revised, green named on the file of A only → green still owes A and says nothing of B', async () => {
			const root = await movedCasePackage({ skipped: false })

			const green = await tdd({ cwd: root, argv: ['green', 'src/a.test.ts'] })

			expect(linesOf({ output: green.output, labels: [SOURCE_LABEL, TARGET_LABEL] })).toEqual([
				`refused  ${SOURCE_LABEL}  ${GREEN_BALANCE_REASONS.leftFile}`,
			])
		})

		it('A red, moved to B declared revised, green named on the file of A and on another case of the file of B → green still owes A and says nothing of B', async () => {
			const root = await movedCasePackage({ skipped: false, extraCase: true })

			const green = await tdd({ cwd: root, argv: ['green', 'src/a.test.ts', Z_LABEL] })

			expect(linesOf({ output: green.output, labels: [SOURCE_LABEL, TARGET_LABEL] })).toEqual([
				`refused  ${SOURCE_LABEL}  ${GREEN_BALANCE_REASONS.leftFile}`,
			])
		})

		it('file f1 of X and Y moved to f2 keeping X, X declared revised and skipped in f2 → green owes the cases X and Y of f1 and says nothing of X in f2', async () => {
			const root = await skippedFilePackage()

			const green = await tdd({ cwd: root, argv: ['green'] })

			expect(linesOf({ output: green.output, labels: [X_LABEL, Y_LABEL, F1_X_LABEL] })).toEqual([
				`refused  ${F1_X_LABEL}  ${GREEN_BALANCE_REASONS.leftChange}`,
				`refused  ${Y_LABEL}  ${GREEN_BALANCE_REASONS.leftChange}`,
			])
		})

		it.each([
			{
				title:
					'file f1 of X and Y moved to f2 keeping X, X declared revised with no red of X → green asks the red of X and still owes Y',
				revised: true,
				lines: [
					`refused  ${X_LABEL}  ${NO_RED_RECEIPT}`,
					`refused  ${Y_LABEL}  ${GREEN_BALANCE_REASONS.leftChange}`,
				],
			},
			{
				title:
					'file f1 of X and Y moved to f2 keeping X, X not declared revised with no red of X → green asks the red of X and still owes Y',
				revised: false,
				lines: [
					`refused  ${X_LABEL}  ${NO_RED_RECEIPT}`,
					`refused  ${F1_X_LABEL}  ${GREEN_BALANCE_REASONS.leftChange}`,
					`refused  ${Y_LABEL}  ${GREEN_BALANCE_REASONS.leftChange}`,
				],
			},
		])('$title', async ({ revised, lines }) => {
			const root = await movedFilePackage({ revised })

			const green = await tdd({ cwd: root, argv: ['green'] })

			expect(linesOf({ output: green.output, labels: [X_LABEL, Y_LABEL, F1_X_LABEL] })).toEqual(
				lines,
			)
		})
	},
)
