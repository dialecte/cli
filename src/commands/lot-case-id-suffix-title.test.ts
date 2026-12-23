/**
 * A case whose title itself ends in ` [p2]`, run by no named project (design CID-1 N4, step 3): a written id is read
 * against the known cases, the whole title first, and its suffix is a project only when no whole title matches. The
 * accept of such a case reads as proven at the commit hook and on the hand-over card, its `lot moved` carries its red
 * to a green, and the resolver names the whole-title case rather than calling the id ambiguous.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	LOT_DONE,
	LOT_FILE_TEST,
	LOT_PRODUCTION,
	LOT_SUM_CALL,
} from '../../test/accept-standing-lot.constants.ts'
import { addTestOf, kindsOf } from '../../test/accept-standing-lot.ts'
import { rebuiltLot, tddIn } from '../../test/carry-tdd-workspace.ts'
import { runHookIn } from '../../test/gate-hook.ts'
import { declaredListOf } from '../../test/lot-case-id.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { noRepositoryCli } from '../../test/repository-cli-probe.ts'
import { git, temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { resolveCaseId } from '../lib/tdd/case-id.ts'
import { findDuplicateCaseIds } from '../lib/tdd/duplicate-case-ids.ts'
import { ACCEPT_REASON_PREFIXES, UNVERIFIED_ACCEPT_LINE } from '../lib/tdd/tdd.constants.ts'
import { runGate } from './gate.ts'
import { runHandover } from './handover.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { RebuiltLot } from '../../test/carry-tdd-workspace.types.ts'
import type { LotsFile } from '../lib/handover/handover.types.ts'
import type { RunCase } from '../lib/tdd/tdd.types.ts'

// the workspaces stub XDG_STATE_HOME into the test's folder (createBriefWorkspace); restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A case of the add file whose title ends in ` [p2]`, passing on the base. */
const SUFFIX_TITLE_CALL = "\tit('two plus two → four [p2]', () => { expect(add(2, 2)).toBe(4) })"
const SUFFIX_TITLE_CASE = `${LOT_FILE_TEST}::add > two plus two → four [p2]`

/** A new test file and its production, first a stub (its case red), then done. */
const TWICE_FILE = 'src/dataflow/twice.test.ts'
const TWICE_PRODUCTION = 'src/dataflow/twice.ts'
const TWICE_STUB =
	"export function twice(value: number): number {\n\tthrow new Error('not implemented: twice')\n}\n"
const TWICE_DONE = 'export function twice(value: number): number {\n\treturn 2 * value\n}\n'

/** The twice file holding its one case, `two twice → four [p2]`, under `describe(group)`: the call the same whatever the group. */
function twiceTestOf(group: string): string {
	return [
		"import { twice } from './twice.ts'",
		"import { describe, expect, it } from 'vitest'",
		`describe('${group}', () => {`,
		"\tit('two twice → four [p2]', () => { expect(twice(2)).toBe(4) })",
		'})',
		'',
	].join('\n')
}

const SUFFIX_TWICE_CASE = `${TWICE_FILE}::twice > two twice → four [p2]`
const RENAMED_TWICE_CASE = `${TWICE_FILE}::doubles > two twice → four [p2]`

const REASON = 'the title ends in a bracketed word'
const ACCEPT_AT = new Date('2026-11-24T10:05:00.000Z')
const AFTER_ACCEPT_AT = new Date('2026-11-24T10:10:00.000Z')

/** The cli path the hand-over card names in its run line when the repository's own cli runs none. */
const CARD_CLI = '/opt/dialecte/dist/cli.js'

/** The hand-over card of the lot's worktree, one lot holding its `src/` (no wrapping). */
function cardOf(lot: RebuiltLot): string {
	const lotsPath = join(temporaryFolder('dialecte-suffix-title-card-'), 'lots.json')
	const lotsFile: LotsFile = {
		repository: lot.worktree,
		branch: git({ root: lot.worktree, args: ['rev-parse', '--abbrev-ref', 'HEAD'] }).trim(),
		head: git({ root: lot.worktree, args: ['rev-parse', 'HEAD'] }).trim(),
		lots: [{ paths: ['src/'], message: 'test(add): a title ending in a bracketed word' }],
	}
	writeFileSync(lotsPath, JSON.stringify(lotsFile))
	return runHandover({
		argv: [lotsPath],
		cliPath: CARD_CLI,
		probe: noRepositoryCli,
		now: AFTER_ACCEPT_AT,
	}).output
}

/** The hook's lines from its tdd step on: in a lot, its scope and design steps run first. */
function fromTddStep(output: string): string[] {
	const lines = output.split('\n')
	return lines.slice(lines.findIndex((line) => /^(ok|FAIL) +tdd /.test(line)))
}

describe('a case title ending in a bracketed word', { timeout: LOT_TDD_SCENARIO_TIMEOUT }, () => {
	it('3.9 the case refused as passing on the base, then lot accept and tdd red → the commit hook reads its accept as proven and the hand-over card counts it', async () => {
		const lot = await rebuiltLot({
			committed: { [LOT_PRODUCTION]: LOT_DONE, [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL]) },
			source: { canned: true },
			rebuilt: { [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL, SUFFIX_TITLE_CALL]) },
			from: false,
		})
		await tddIn({ cwd: lot.worktree, argv: ['red'] })
		const accepted = await lotCommand({
			cwd: lot.worktree,
			argv: ['accept', SUFFIX_TITLE_CASE, REASON],
			now: ACCEPT_AT,
		})
		await tddIn({ cwd: lot.worktree, argv: ['red'], now: AFTER_ACCEPT_AT })
		git({ root: lot.worktree, args: ['add', '-A'] })

		const result = await runHookIn({ cwd: lot.worktree })
		// the hand-over stages each lot itself: the index the hook read is emptied first
		git({ root: lot.worktree, args: ['reset', '-q'] })
		// the card counts the cases a gate judged on this tree: the gate runs first
		const gate = await runGate({ cwd: lot.worktree, argv: ['--declare', 'src/'] })
		const card = cardOf(lot)

		expect({
			accept: accepted.exitCode,
			receipts: kindsOf(lot.worktree, SUFFIX_TITLE_CASE),
			tdd: fromTddStep(result.output)[0],
			gate: gate.exitCode,
			card,
			unverified: card.includes(UNVERIFIED_ACCEPT_LINE.replace('{why}', '')),
		}).toEqual({
			accept: 0,
			receipts: expect.arrayContaining(['accepted']),
			tdd: expect.stringMatching(/^ok +tdd /),
			gate: 0,
			card: expect.stringContaining(`${ACCEPT_REASON_PREFIXES.base}${REASON}`),
			unverified: false,
		})
	})

	it('3.10 the case red, then green, then its describe renamed with its call unchanged and lot moved from its whole id → the entry stored as written, tdd red carries its red to the new name, tdd green passes', async () => {
		const lot = await rebuiltLot({
			committed: { [LOT_PRODUCTION]: LOT_DONE, [LOT_FILE_TEST]: addTestOf([LOT_SUM_CALL]) },
			source: { canned: true },
			rebuilt: {
				[TWICE_PRODUCTION]: TWICE_STUB,
				[TWICE_FILE]: twiceTestOf('twice'),
			},
			from: false,
		})
		await tddIn({ cwd: lot.worktree, argv: ['red'] })
		writeFiles({ root: lot.worktree, files: { [TWICE_PRODUCTION]: TWICE_DONE } })
		await tddIn({ cwd: lot.worktree, argv: ['green'] })
		writeFiles({ root: lot.worktree, files: { [TWICE_FILE]: twiceTestOf('doubles') } })
		const moved = await lotCommand({
			cwd: lot.worktree,
			argv: ['moved', SUFFIX_TWICE_CASE, RENAMED_TWICE_CASE, REASON],
			now: ACCEPT_AT,
		})

		const red = await tddIn({ cwd: lot.worktree, argv: ['red'], now: AFTER_ACCEPT_AT })
		const green = await tddIn({ cwd: lot.worktree, argv: ['green'], now: AFTER_ACCEPT_AT })

		expect({
			moved: moved.exitCode,
			entries: declaredListOf({ lot, list: 'moved' }),
			last: red.output.split('\n').at(-1),
			receipts: kindsOf(lot.worktree, RENAMED_TWICE_CASE),
			green: green.exitCode,
		}).toEqual({
			moved: 0,
			entries: [{ from: SUFFIX_TWICE_CASE, to: RENAMED_TWICE_CASE, reason: REASON }],
			last: expect.stringMatching(/^tdd red: 1 red, /),
			receipts: expect.arrayContaining(['red']),
			green: 0,
		})
	})

	it('3.11 resolveCaseId, exact: X alone, the known set holds only the projectless case titled G [p2], the id file::G [p2] → that case by its whole title', () => {
		const file = 'src/g.test.ts'
		const wholeTitle = { file, name: 'G [p2]', project: '' }

		const resolved = resolveCaseId({
			written: `${file}::G [p2]`,
			known: [wholeTitle],
			projects: 'exact',
		})

		expect(resolved).toEqual({ cases: [wholeTitle] })
	})

	it('3.11 findDuplicateCaseIds: X and Y, the projectless case titled G [p2] and the case G of project p2 print the same id → refused as one duplicate printed id of both cases', () => {
		const file = 'src/g.test.ts'
		function run(params: { name: string; project: string; line: number }): RunCase {
			return {
				file,
				name: params.name,
				project: params.project,
				state: 'failed',
				caseHash: 'hash',
				body: '',
				ofChange: true,
				ofBase: false,
				location: { line: params.line, column: 1 },
			}
		}

		const duplicates = findDuplicateCaseIds([
			run({ name: 'G [p2]', project: '', line: 3 }),
			run({ name: 'G', project: 'p2', line: 5 }),
		])

		expect(duplicates.map((group) => ({ file: group.file, lines: group.lines }))).toEqual([
			{ file, lines: [3, 5] },
		])
	})
})
