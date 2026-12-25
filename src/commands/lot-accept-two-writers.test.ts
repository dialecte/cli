/**
 * The writers of `lot.json` read it under the lot's record lock and write it whole: a person's line written while the
 * lane's verb holds a stale copy is never lost, and the file is never written in place. The holder is a real second
 * process that takes the lot's `record.lock`, writes a person line the way a person's accept does, and frees the lock.
 */
import { existsSync, lstatSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import {
	LOT_ACCEPT_REASON,
	LOT_DOUBLE_CASE,
	LOT_PERSON,
} from '../../test/accept-standing-lot.constants.ts'
import { existingBehaviourLot } from '../../test/accept-standing-lot.ts'
import { tddIn } from '../../test/carry-tdd-workspace.ts'
import { TDD_NOW } from '../../test/carry-workspace.constants.ts'
import { lotCommand } from '../../test/lot-command.ts'
import { temporaryFolder } from '../../test/scratch-repository.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import {
	HOLD_SCRIPT,
	PID_LOCK_MODULE,
	RELEASE_SCRIPT,
	RELEASED_AT_FILE,
} from '../../test/two-writers.constants.ts'
import { startHeldChild } from '../../test/two-writers.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { REPLACED_LINK_REFUSAL } from '../lib/store/store.constants.ts'
import { RECORD_LOCK_FILE } from '../lib/store/update-record.constants.ts'
import { LOT_FILE } from '../lib/worktree/worktree.constants.ts'
import {
	ACCEPT_STORE_FILE,
	AGENT_HOLD_MS,
	ENTRY_REASON,
	KEPT_CASE,
	LINKED_CASE,
	PERSON_CASE,
	PERSON_HOLD_MS,
	REMOVE_HOLD_MS,
	REMOVED_CASE,
	UNREADABLE_HOLD_MS,
	UNREADABLE_LOT_FILES,
} from './lot-accept-two-writers.constants.ts'

import { describe, expect, it } from 'vitest'

import type { RebuiltLot } from '../../test/carry-tdd-workspace.types.ts'

function declarationOf(cases: string[]): string {
	return `${JSON.stringify({ accept: cases.map((entry) => ({ case: entry, reason: ENTRY_REASON })) }, null, '\t')}\n`
}

function casesOf(path: string): string[] {
	const { accept } = JSON.parse(readFileSync(path, 'utf8')) as { accept?: { case: string }[] }
	return (accept ?? []).map((entry) => entry.case)
}

function acceptLinesOf(lotFolder: string): string[] {
	const path = join(lotFolder, ACCEPT_STORE_FILE)
	return existsSync(path) ? readFileSync(path, 'utf8').split('\n').filter(Boolean) : []
}

/** A real lot whose double case passes on the base and whose `tdd red` ran: an accept of it counts. */
async function acceptableLot(): Promise<RebuiltLot> {
	const lot = await existingBehaviourLot()
	await tddIn({ cwd: lot.worktree, argv: ['red'] })
	return lot
}

/** A child that holds the lot's record lock, then writes `written` as `lotFile` and frees it. */
function holder(params: { lot: RebuiltLot; lotFile: string; written: string; holdMs: number }) {
	const folder = temporaryFolder('lot-two-writers-')
	const child = startHeldChild({
		folder,
		hold: HOLD_SCRIPT,
		release: RELEASE_SCRIPT,
		holdMs: params.holdMs,
		args: [
			PID_LOCK_MODULE,
			join(params.lot.lotFolder, RECORD_LOCK_FILE),
			params.lotFile,
			params.written,
		],
	})
	return {
		...child,
		releasedAt: () => Number(readFileSync(join(folder, RELEASED_AT_FILE), 'utf8')),
	}
}

describe('lot.json writers under the record lock', { timeout: HELPER_SCENARIO_TIMEOUT }, () => {
	it('an accept held from before the verb (writeDeclared) -> re-reads under the lock and applies only its entry, a person line written meanwhile survives', async () => {
		const lot = await acceptableLot()
		const lotFile = join(lot.worktree, LOT_FILE)
		const held = holder({
			lot,
			lotFile,
			written: declarationOf([PERSON_CASE]),
			holdMs: AGENT_HOLD_MS,
		})
		await held.ready

		const result = await lotCommand({
			cwd: lot.worktree,
			argv: ['accept', LOT_DOUBLE_CASE, LOT_ACCEPT_REASON],
			now: TDD_NOW,
		})
		const exit = await held.exited

		const cases = casesOf(lotFile)
		expect({
			exits: [exit.exit, result.exitCode],
			person: cases.includes(PERSON_CASE),
			accepted: cases.filter((entry) => entry !== PERSON_CASE).length,
			line: existsSync(join(lot.lotFolder, 'accepts.jsonl')),
		}).toEqual({ exits: [0, 0], person: true, accepted: 1, line: true })
	})

	it.each(UNREADABLE_LOT_FILES)(
		'an accept whose write is refused under the lock (writeAccept, $name) -> exits 1 and adds no line to the accept store',
		async ({ written, refusalStart }) => {
			const lot = await acceptableLot()
			const lotFile = join(lot.worktree, LOT_FILE)
			const held = holder({ lot, lotFile, written, holdMs: UNREADABLE_HOLD_MS })
			await held.ready
			const before = acceptLinesOf(lot.lotFolder)

			const result = await lotCommand({
				cwd: lot.worktree,
				argv: ['accept', LOT_DOUBLE_CASE, LOT_ACCEPT_REASON],
				now: TDD_NOW,
			})
			await held.exited

			expect({
				exitCode: result.exitCode,
				refusedAtTheWrite: result.output.includes(
					fillMessage({ template: refusalStart, values: { path: lotFile } }),
				),
				newLines: acceptLinesOf(lot.lotFolder).slice(before.length),
			}).toEqual({ exitCode: 1, refusedAtTheWrite: true, newLines: [] })
		},
	)

	it('a --remove (removeEntry) -> re-reads under the lock and removes only its entry', async () => {
		const lot = await acceptableLot()
		const lotFile = join(lot.worktree, LOT_FILE)
		mkdirSync(join(lot.worktree, '.dialecte'), { recursive: true })
		writeFileSync(lotFile, declarationOf([REMOVED_CASE, KEPT_CASE]))
		const held = holder({
			lot,
			lotFile,
			written: declarationOf([REMOVED_CASE, KEPT_CASE, PERSON_CASE]),
			holdMs: REMOVE_HOLD_MS,
		})
		await held.ready

		const result = await lotCommand({
			cwd: lot.worktree,
			argv: ['accept', '--remove', REMOVED_CASE],
			now: TDD_NOW,
		})
		await held.exited

		expect({ exit: result.exitCode, cases: casesOf(lotFile) }).toEqual({
			exit: 0,
			cases: [KEPT_CASE, PERSON_CASE],
		})
	})

	it('the declaration write (writeDeclaration) -> goes through replaceWhole: a link at lot.json is refused, the file it names unchanged', async () => {
		const lot = await acceptableLot()
		const lotFile = join(lot.worktree, LOT_FILE)
		const target = join(temporaryFolder('lot-linked-'), 'lot.json')
		const text = declarationOf([LINKED_CASE, KEPT_CASE])
		writeFileSync(target, text)
		mkdirSync(join(lot.worktree, '.dialecte'), { recursive: true })
		symlinkSync(target, lotFile)

		let said = ''
		try {
			said = (await lotCommand({ cwd: lot.worktree, argv: ['accept', '--remove', LINKED_CASE] }))
				.output
		} catch (error) {
			said = String(error)
		}

		expect({
			refused: said.includes(REPLACED_LINK_REFUSAL),
			linkKept: lstatSync(lotFile).isSymbolicLink(),
			target: readFileSync(target, 'utf8'),
		}).toEqual({ refused: true, linkKept: true, target: text })
	})

	it("a person accept run from main (writePersonAccept) -> takes the lot's record lock, not the cwd's: it ends after the holder freed it", async () => {
		const lot = await acceptableLot()
		const lotFile = join(lot.worktree, LOT_FILE)
		const held = holder({
			lot,
			lotFile,
			written: declarationOf([PERSON_CASE]),
			holdMs: PERSON_HOLD_MS,
		})
		await held.ready

		const result = await lotCommand({
			cwd: lot.start.repository,
			argv: [
				'accept',
				LOT_DOUBLE_CASE,
				LOT_ACCEPT_REASON,
				'--by',
				LOT_PERSON,
				'--lot',
				basename(lot.lotFolder),
			],
			now: TDD_NOW,
		})
		const returnedAt = Date.now()
		await held.exited

		expect({
			exit: result.exitCode,
			afterRelease: returnedAt >= held.releasedAt(),
			cases: casesOf(lotFile).length,
		}).toEqual({ exit: 0, afterRelease: true, cases: 2 })
	})
})
