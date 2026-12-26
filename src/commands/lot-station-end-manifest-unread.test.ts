/**
 * `lot station end` while the package.json of the lot's worktree cannot be read: whether a frozen test changed is not
 * known, so the end is refused naming the file, no event written, and the edit is still refused once the file is
 * repaired (the anchor did not move).
 */
import { readFileSync, writeFileSync } from 'node:fs'

import { FROZEN_EDIT_REWRITE } from '../../test/frozen-edit-lot.constants.ts'
import {
	createFrozenEditLot,
	endRun,
	overwriteFile,
	startStep,
} from '../../test/frozen-edit-lot.ts'
import { eventsOf } from '../../test/lot-station-workspace.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import { rawEndLines, recordAnchorEnd } from '../../test/station-tree-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { StationLot } from '../../test/lot-station-workspace.types.ts'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const VALID = '{ "name": "demo" }\n'
const FROZEN = 'src/a.test.ts'
/** A well-formed tree id that no repository holds. */
const UNHELD_TREE = '0123456789abcdef0123456789abcdef01234567'

/** A lot whose anchor end froze the tests, an implementer running since, a frozen test then rewritten. */
function lotWithFrozenEdit(): { lot: StationLot; run: string } {
	const lot = createFrozenEditLot()
	recordAnchorEnd({ lot })
	const run = startStep({ lot, name: 'implementer' })
	overwriteFile({ lot, file: FROZEN, text: FROZEN_EDIT_REWRITE })
	return { lot, run }
}

/** The implementer's end: its answer and the count of events it wrote. */
function endOf(params: { lot: StationLot; run: string }) {
	const before = eventsOf(params.lot).length
	const answered = endRun({ ...params, name: 'implementer', words: [] })
	return {
		exitCode: answered.exitCode,
		output: answered.output,
		written: eventsOf(params.lot).length - before,
	}
}

describe(
	'lot station end: a package.json that cannot be read',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		it.each([
			['no JSON', '{ not json\n', 'it is not JSON'],
			[
				'a dialecte.risk.high that is a text',
				'{ "dialecte": { "risk": { "high": "src/**" } } }\n',
				'"dialecte.risk.high" must be a list of globs',
			],
		])(
			'a frozen test edited, the package.json holding %s -> refused naming the file, no event',
			(_name, text, words) => {
				const { lot, run } = lotWithFrozenEdit()
				writeFiles({ root: lot.worktree, files: { 'package.json': text } })

				expect(endOf({ lot, run })).toEqual({
					exitCode: 2,
					output: [
						`lot station: the implementer station of ${lot.name} cannot end: whether frozen test code changed is not known: ${lot.worktree}/package.json cannot be read: ${words}`,
						'route: repair what that line names, then end this station again',
					].join('\n'),
					written: 0,
				})
			},
		)

		it('the package.json repaired after that refusal, the edit still there -> refused as a frozen edit since the same end', () => {
			const { lot, run } = lotWithFrozenEdit()
			writeFiles({ root: lot.worktree, files: { 'package.json': '{ not json\n' } })
			endOf({ lot, run })
			writeFiles({ root: lot.worktree, files: { 'package.json': VALID } })
			const [anchor] = rawEndLines({ lot }).slice(-1)

			const ended = endOf({ lot, run })

			expect({
				station: anchor?.station,
				exitCode: ended.exitCode,
				files: ended.output.split('\n').filter((line) => line.startsWith('  ')),
				written: ended.written,
			}).toEqual({
				station: 'test-reviewer',
				exitCode: 2,
				files: [`  frozen: ${FROZEN}`],
				written: 0,
			})
		})

		it('a frozen test edited, the tree of the last end held by no repository -> refused by the ledger, the file named, no event', () => {
			const { lot, run } = lotWithFrozenEdit()
			const [anchor] = rawEndLines({ lot }).slice(-1)
			const events = readFileSync(lot.eventsFile, 'utf8')
			writeFileSync(lot.eventsFile, events.replaceAll(String(anchor?.stateTree), UNHELD_TREE))

			expect(endOf({ lot, run })).toEqual({
				exitCode: 2,
				output: [
					`lot station: the implementer station of ${lot.name} cannot end: test code a red froze or left open changed after the end of run ${String(anchor?.run)} (${String(anchor?.at)}), with no test-writer station open:`,
					`  frozen: ${FROZEN}`,
					'route: put each file back to the bytes its red froze (`git show HEAD:<file>` when they are committed), end this station again; when nobody holds those bytes, move the tdd ledger aside, end this station again (it goes on, and records that it was not checked), then put the ledger back',
				].join('\n'),
				written: 0,
			})
		})
	},
)
