/**
 * What the gate's tdd step says of an accept entry that does not count: the case lines carry the notes of the one
 * classifier (then the open note of a file red left open), and an open file whose case is accepted with its receipt
 * not written prints its open block and names the missing step.
 */
import {
	LOT_ACCEPT_REASON,
	LOT_DOUBLE_CASE,
	LOT_FILE_TEST,
} from '../../../test/accept-standing-lot.constants.ts'
import {
	acceptedLot,
	caseHashNoteOf,
	otherVersionLot,
	receiptNotWrittenLot,
} from '../../../test/accept-standing-lot.ts'
import {
	commitAll,
	declarationNoteOf,
	repairedVitestLot,
	unreadTextOf,
	unresolvedBaseLot,
} from '../../../test/package-declaration-lot.ts'
import { countingStep, createCounter, headOf, runGateIn } from '../../../test/scratch-checks.ts'
import { git, writeFiles } from '../../../test/scratch-repository.ts'
import { createVitestPackage } from '../../../test/scratch-vitest-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readPackageJson } from '../package-json.ts'
import { checkTddReceipts } from './check-tdd-receipts.ts'
import {
	FILE_OPEN_HEADER,
	FILE_OPEN_REASON,
	FILE_OPEN_ROUTE,
	FILE_OPEN_ROW,
	FILE_OPEN_THEN,
	OPEN_NOTE_SELF,
	OPEN_NOTE_STATES,
} from './file-freeze.constants.ts'
import { readPackageDeclaration } from './package-declaration.ts'
import { readLedger } from './tdd-files.ts'
import {
	ACCEPT_REASON_PREFIXES,
	LEDGER_VERSION,
	TDD_BASE_SOURCES,
	TDD_LEDGER_FILE,
	TDD_NEXT_STEPS,
	UNNAMED_LOT,
} from './tdd.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RebuiltLot } from '../../../test/carry-tdd-workspace.types.ts'
import type { TddReceipt } from './tdd.types.ts'

// a lot fixture stubs `XDG_STATE_HOME` into its own folder: a later gate would write its state there
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

vi.mock(import('./package-declaration.ts'), async function countedDeclarationReads(importOriginal) {
	const original = await importOriginal()
	return { ...original, readPackageDeclaration: vi.fn(original.readPackageDeclaration) }
})

/** A vitest lot whose base reads, with a commit of its own (`unread`) whose `package.json` does not parse. */
function lotWithUnreadCommit(): { root: string; unread: string } {
	const manifest = {
		name: 'demo',
		type: 'module',
		devDependencies: { vitest: '^4.1.8' },
		dialecte: { gate: { full: [countingStep({ counter: createCounter(), name: 'check' })] } },
	}
	const text = `${JSON.stringify(manifest, null, '\t')}\n`
	const root = createVitestPackage({ files: { 'package.json': text } })
	git({ root, args: ['checkout', '-q', '-b', 'lot'] })
	writeFiles({ root, files: { 'package.json': '{' } })
	commitAll(root)
	const unread = headOf(root)
	writeFiles({ root, files: { 'package.json': text } })
	commitAll(root)
	return { root, unread }
}

/** A vitest lot, all committed, whose `dialecte.baseBranch` names no branch: the lot base cannot be resolved. */
function unresolvedVitestLot(): { root: string } {
	const root = createVitestPackage({})
	git({ root, args: ['checkout', '-q', '-b', 'lot'] })
	const manifest = {
		name: 'demo',
		type: 'module',
		devDependencies: { vitest: '^4.1.8' },
		dialecte: { baseBranch: 'nowhere' },
	}
	writeFiles({ root, files: { 'package.json': `${JSON.stringify(manifest, null, '\t')}\n` } })
	commitAll(root)
	return { root }
}

/** The open note of a row its file's red refused, in the file's `state` (design FRZ-1 D5). */
function selfNoteOf(state: string): string {
	return fillMessage({ template: OPEN_NOTE_SELF, values: { state } })
}

/** The gate's block of the lot's open test file, from the refused receipts its red wrote; the gate names no lot. */
function openBlockOf(lot: RebuiltLot): string[] {
	const ledger = readLedger(lot.worktree)
	const rows =
		'failure' in ledger
			? []
			: ledger.entries.filter(
					(entry): entry is TddReceipt => entry.kind === 'refused' && entry.file === LOT_FILE_TEST,
				)
	const route = fillMessage({ template: FILE_OPEN_ROUTE, values: { lot: UNNAMED_LOT } })
	return [
		fillMessage({
			template: FILE_OPEN_HEADER,
			values: { file: LOT_FILE_TEST, count: String(rows.length) },
		}),
		...rows.map((entry) =>
			fillMessage({
				template: FILE_OPEN_ROW,
				values: { row: `${entry.file}::${entry.name}`, reason: entry.reason ?? '', route },
			}),
		),
		FILE_OPEN_THEN,
	]
}

/** The tdd step's reason and lines as the gate reads them in the lot's worktree. */
async function stepOf(lot: RebuiltLot): Promise<{ reason?: string; lines: string[] }> {
	const check = await checkTddReceipts({
		root: lot.worktree,
		packageJson: readPackageJson(lot.worktree),
		measureLot: true,
	})
	return {
		reason: check.reason,
		lines: [...(check.lines ?? []), ...(check.details ?? [])],
	}
}

describe('the gate tdd step: the case lines carry the notes of the accept', () => {
	it(
		'accepted, receipt not written (case 1) → the case line holds the receiptNotWritten note, then the open note',
		async () => {
			const lot = await receiptNotWrittenLot()
			const note = caseHashNoteOf({ lot, label: LOT_DOUBLE_CASE, standing: 'receipt-not-written' })

			const { lines } = await stepOf(lot)

			expect(lines).toContain(
				`missing receipt  ${LOT_DOUBLE_CASE}  ${note}  ${selfNoteOf(OPEN_NOTE_STATES.open)}`,
			)
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)

	it(
		'an accept of another version of the case (V1) → the case line holds the otherVersionRed note, then the edited-since open note',
		async () => {
			const lot = await otherVersionLot()
			const note = caseHashNoteOf({ lot, label: LOT_DOUBLE_CASE, standing: 'other-version' })

			const { lines } = await stepOf(lot)

			expect(lines).toContain(
				`missing receipt  ${LOT_DOUBLE_CASE}  ${note}  ${selfNoteOf(OPEN_NOTE_STATES.edited)}`,
			)
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)
})

describe('the gate tdd step: an open file whose case is accepted, receipt not written', () => {
	it(
		'the reason names the open file, never test code changed outside tdd red; the lines hold the open block, then the receiptNotWritten step, before the tail',
		async () => {
			const lot = await receiptNotWrittenLot()
			const note = caseHashNoteOf({ lot, label: LOT_DOUBLE_CASE, standing: 'receipt-not-written' })
			const block = openBlockOf(lot)

			const { reason, lines } = await stepOf(lot)

			const start = lines.indexOf(block[0])
			expect({
				reason,
				block: lines.slice(start, start + block.length),
				blockBeforeNote: start >= 0 && start < lines.indexOf(note),
				named: lines.includes(note),
				beforeTail: lines.indexOf(note) < lines.indexOf(TDD_NEXT_STEPS),
				tailLast: lines.at(-1),
			}).toEqual({
				reason: `2 of 2 case(s) of the change without a red receipt then a green one; ${fillMessage({ template: FILE_OPEN_REASON, values: { count: '1', files: LOT_FILE_TEST } })}`,
				block,
				blockBeforeNote: true,
				named: true,
				beforeTail: true,
				tailLast: TDD_NEXT_STEPS,
			})
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)
})

describe('the gate tdd step: guard, a counted accept', () => {
	it(
		'guard: a counted accept shows its evidence line with the case and its reason, and no note',
		async () => {
			const lot = await acceptedLot()

			const { lines } = await stepOf(lot)

			expect(lines).toContain(
				`accepted  ${LOT_DOUBLE_CASE}  ${ACCEPT_REASON_PREFIXES.base}${LOT_ACCEPT_REASON}`,
			)
		},
		LOT_TDD_SCENARIO_TIMEOUT,
	)
})

describe('the gate tdd step over an unread declaration', () => {
	it('gate --fast, the lot base not resolvable → failed with the refusal', async () => {
		const { root } = unresolvedBaseLot({})
		writeFiles({ root, files: { 'test/helper.ts': 'export const helper = 1\n' } })

		const check = await checkTddReceipts({ root, packageJson: readPackageJson(root) })

		expect(check).toEqual({ status: 'failed', reason: unreadTextOf(root) })
	})

	it('gate --fast, the lot base not resolvable, nothing to judge → the declaration is not asked: skipped', async () => {
		const { root } = unresolvedBaseLot({})

		const check = await checkTddReceipts({ root, packageJson: readPackageJson(root) })

		expect(check).toEqual({ status: 'skipped', reason: 'the package does not test with vitest' })
	})

	it('gate --fast, a vitest package with nothing to judge → passes, the declaration not asked', async () => {
		const { root } = unresolvedVitestLot()

		const check = await checkTddReceipts({ root, packageJson: readPackageJson(root) })

		expect(check).toEqual({
			status: 'passed',
			cases: [],
			note: 'no test code new or changed since the base',
		})
	})

	it('gate --fast, a red in the ledger and no file changed → the declaration is asked: refused', async () => {
		const { root } = unresolvedVitestLot()
		const red = {
			kind: 'red',
			file: 'src/a.test.ts',
			name: 'a case',
			testFileHash: 'a'.repeat(64),
			caseHash: 'b'.repeat(64),
			productionHash: 'c'.repeat(64),
		}
		writeFiles({
			root,
			files: {
				[`.git/${TDD_LEDGER_FILE}`]: JSON.stringify({ version: LEDGER_VERSION, entries: [red] }),
			},
		})

		const check = await checkTddReceipts({ root, packageJson: readPackageJson(root) })

		expect(check).toEqual({ status: 'failed', reason: unreadTextOf(root) })
	})

	it('a lot exempt from tdd, HEAD naming a commit git lacks → refused with the text', async () => {
		const root = createVitestPackage({})
		// no base branch is left: the base is HEAD itself, which only reading it shows missing
		git({ root, args: ['checkout', '-q', '-b', 'damaged'] })
		git({ root, args: ['branch', '-q', '-D', 'main'] })
		writeFiles({
			root,
			files: {
				'.dialecte/lot.json': JSON.stringify({ tdd: 'exempt: a docs lot' }),
				'.git/refs/heads/damaged': `${'1'.repeat(40)}\n`,
			},
		})

		const check = checkTddReceipts({ root, packageJson: readPackageJson(root) })

		await expect(check).resolves.toEqual({ status: 'failed', reason: unreadTextOf(root) })
	})

	it('a passed flag base is never the base the declaration is read at', async () => {
		const { root, unread } = lotWithUnreadCommit()

		const check = await checkTddReceipts({
			root,
			packageJson: readPackageJson(root),
			base: { commit: unread, kind: 'flag', source: TDD_BASE_SOURCES.flag },
			measureLot: true,
		})

		expect(check.status).toBe('passed')
		expect(check.details ?? []).toEqual([])
	})

	it('gate --full --base <ref> → the declaration is the lot base’s, not the ref’s', async () => {
		const { root, unread } = lotWithUnreadCommit()

		const result = await runGateIn({ cwd: root, argv: ['--full', '--base', unread] })

		expect(result.exitCode).toBe(0)
		expect(result.output).not.toContain('at the lot base')
	})

	it('a whole-lot check reads the declaration once', async () => {
		const { root } = lotWithUnreadCommit()
		writeFiles({ root, files: { 'test/helper.ts': 'export const helper = 1\n' } })
		vi.mocked(readPackageDeclaration).mockClear()

		await checkTddReceipts({ root, packageJson: readPackageJson(root), measureLot: true })

		expect(readPackageDeclaration).toHaveBeenCalledTimes(1)
	})

	it('a base package.json that does not parse, repaired → passes, saying whose declaration counts', async () => {
		const root = repairedVitestLot()
		commitAll(root)

		const check = await checkTddReceipts({
			root,
			packageJson: readPackageJson(root),
			measureLot: true,
		})

		const said = [check.note, check.baseNote, ...(check.lines ?? []), ...(check.details ?? [])]
		expect(check.status).toBe('passed')
		expect(said.join('\n')).toContain(declarationNoteOf(root))
	})
})
