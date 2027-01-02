/**
 * The lot `lot voided` acts on: A4 red on the buggy production through the real `tdd red`, its case still in its file.
 * With `revised`, A4 is then revised in place inside a running test-writer station (`lot revised`) to a body that passes
 * on the lot base, and `tdd red` refuses it. With `base: 'fixed'` the lot base is right, A4 was red against the lot's own
 * broken production, and the production is put right before the revision. The verb is called only through `runLotCommand`.
 */
import { rmSync, symlinkSync } from 'node:fs'
import { basename, join } from 'node:path'

import { readIdentity } from '../src/lib/store/identity.ts'
import { appendEntries, ledgerPath, readLedger } from '../src/lib/tdd/tdd-files.ts'
import { briefWith, writeBriefFile } from './brief-workspace.ts'
import { rebuiltLot, tddIn } from './carry-tdd-workspace.ts'
import { lotCommand } from './lot-command.ts'
import { entriesOf } from './lot-start-workspace.ts'
import {
	A4_CALL,
	A4_LABEL,
	A4_RED_AT,
	RETIRE_AT,
	RETIRE_BUGGY,
	RETIRE_FILE,
	RETIRE_FIXED,
	RETIRE_PRODUCTION,
	SUM_CALL,
} from './retire-lot.constants.ts'
import { retireTestOf, retireWordsOf } from './retire-lot.ts'
import { writeFiles } from './scratch-repository.ts'
import {
	A4_REVISED_PASSING_CALL,
	AGAIN_BRANCH,
	AGAIN_FEATURE,
	AGAIN_START_AT,
	B_BUGGY,
	B_FILE,
	B_FIXED,
	B_GREEN_AT,
	B_MANIFEST,
	B_PRODUCTION,
	B_RED_AT,
	B_TEST,
	OTHER_PACKAGE,
	SOURCE_GREEN_AT,
	STOP_REASON,
	VOIDED_REFUSED_AT,
	VOIDED_REVISED_AT,
	VOIDED_REVISION_REASON,
	VOIDED_STATION_AT,
} from './voided-lot.constants.ts'

import type { CommandResult } from '../src/lib/command-result.types.ts'
import type { StrandedLot } from './retire-lot.types.ts'

/**
 * A4 holds a red and is still listed. `committedCall` puts a form of A4 in the lot base too, so the file can be put back
 * to the base bytes; `revised` runs the revision and the refused `tdd red` after the red.
 */
export async function voidedLotOf(
	params: { revised?: boolean; committedCall?: string; base?: 'buggy' | 'fixed' } = {},
): Promise<StrandedLot> {
	const committedCalls = params.committedCall === undefined ? [] : [params.committedCall]
	const lot = await rebuiltLot({
		committed: {
			[RETIRE_PRODUCTION]: params.base === 'fixed' ? RETIRE_FIXED : RETIRE_BUGGY,
			[RETIRE_FILE]: retireTestOf([SUM_CALL, ...committedCalls]),
		},
		source: { canned: true },
		rebuilt: {
			[RETIRE_PRODUCTION]: RETIRE_BUGGY,
			[RETIRE_FILE]: retireTestOf([SUM_CALL, A4_CALL]),
		},
		from: false,
	})
	const name = basename(lot.lotFolder)
	await tddIn({ cwd: lot.worktree, argv: ['red'], now: A4_RED_AT })
	if (params.revised !== true) return { lot, name }
	if (params.base === 'fixed')
		writeFiles({ root: lot.worktree, files: { [RETIRE_PRODUCTION]: RETIRE_FIXED } })
	await verbOf({
		cwd: lot.worktree,
		argv: ['station', name, 'start', 'test-writer', '--step', '1'],
		now: VOIDED_STATION_AT,
	})
	writeFiles({
		root: lot.worktree,
		files: { [RETIRE_FILE]: retireTestOf([SUM_CALL, A4_REVISED_PASSING_CALL]) },
	})
	await verbOf({
		cwd: lot.worktree,
		argv: ['revised', A4_LABEL, VOIDED_REVISION_REASON],
		now: VOIDED_REVISED_AT,
	})
	await tddIn({ cwd: lot.worktree, argv: ['red'], now: VOIDED_REFUSED_AT })
	return { lot, name }
}

/** A lot verb of the given that must succeed: it throws with its output otherwise. */
async function verbOf(params: { cwd: string; argv: string[]; now: Date }): Promise<void> {
	const result = await lotCommand(params)
	if (result.exitCode !== 0)
		throw new Error(`lot ${params.argv.join(' ')} failed (${result.exitCode}): ${result.output}`)
}

/** The ledger of the lot's worktree rewritten with `reason` on its refused receipts, as another cli version stored it. */
export function storeRefusalReason(params: { stranded: StrandedLot; reason: string }): void {
	const { worktree } = params.stranded.lot
	const ledger = readLedger(worktree)
	if ('failure' in ledger) throw new Error(`the ledger does not read: ${ledger.failure}`)
	const entries = ledger.entries.map((entry) =>
		entry.kind === 'refused' ? { ...entry, reason: params.reason } : entry,
	)
	rmSync(ledgerPath(worktree))
	const refused = appendEntries({ root: worktree, entries })
	if (refused !== undefined) throw new Error(`the ledger refused the entries: ${refused.refused}`)
}

/** `lot <retireVerb> <words>` from `cwd`; `gone` and `voided` take the same words. */
export function retireAs(params: {
	retireVerb: 'gone' | 'voided'
	cwd: string
	words: string[]
	now?: Date
}): Promise<CommandResult> {
	return lotCommand({
		cwd: params.cwd,
		argv: [params.retireVerb, ...params.words],
		now: params.now ?? RETIRE_AT,
	})
}

/** A person's void of A4, signed from the main checkout. */
export function voidA4(params: { stranded: StrandedLot }): Promise<CommandResult> {
	const { stranded } = params
	return retireAs({
		retireVerb: 'voided',
		cwd: stranded.lot.start.repository,
		words: retireWordsOf({ stranded }),
	})
}

/** `voidedLotOf`, then the production put right and A4's green: a lot whose A4 holds a proof a rebuild can carry. */
export async function provenLotOf(): Promise<StrandedLot> {
	const stranded = await voidedLotOf()
	const { worktree } = stranded.lot
	writeFiles({ root: worktree, files: { [RETIRE_PRODUCTION]: RETIRE_FIXED } })
	await tddIn({ cwd: worktree, argv: ['green'], now: SOURCE_GREEN_AT })
	return stranded
}

/**
 * The given lot stopped, and the lot `lot start --from` makes of it on a fresh branch: its worktree linked to the
 * source's vitest and holding the source's test file and its right production. `lot` is the new one, `source` the
 * stopped one.
 */
export async function rebuiltFromOf(params: { stranded: StrandedLot }): Promise<StrandedLot> {
	const { stranded } = params
	const { start } = stranded.lot
	await verbOf({
		cwd: start.repository,
		argv: ['stop', stranded.name, '--reason', STOP_REASON],
		now: AGAIN_START_AT,
	})
	writeBriefFile({
		workspace: start.workspace,
		brief: briefWith({ branch: AGAIN_BRANCH, feature: AGAIN_FEATURE }),
	})
	const before = entriesOf(start.store)
	await verbOf({
		cwd: start.cwd,
		argv: ['start', start.workspace.briefPath, '--from', stranded.name],
		now: AGAIN_START_AT,
	})
	const name = entriesOf(start.store).find((entry) => !before.includes(entry))
	const lotFolder = name === undefined ? undefined : join(start.store, name)
	const worktree =
		lotFolder === undefined ? undefined : (readIdentity({ lotFolder })?.worktree ?? undefined)
	// never a made-up folder: a relative one lands in the cwd's own repository and writes its tdd ledger
	if (name === undefined || lotFolder === undefined || worktree === undefined)
		throw new Error(`lot start --from ${stranded.name} made no lot worktree`)
	symlinkSync(join(stranded.lot.worktree, 'node_modules'), join(worktree, 'node_modules'))
	writeFiles({
		root: worktree,
		files: {
			[RETIRE_PRODUCTION]: RETIRE_FIXED,
			[RETIRE_FILE]: retireTestOf([SUM_CALL, A4_CALL]),
		},
	})
	const source = {
		...stranded.lot.source,
		name: stranded.name,
		lotFolder: stranded.lot.lotFolder,
		worktree: stranded.lot.worktree,
		ledgerFile: undefined,
	}
	return { lot: { start, source, lotFolder, worktree }, name }
}

/** The files of `OTHER_PACKAGE` with `production`, written in the lot's worktree; the package's folder there. */
export function writeOtherPackage(params: { stranded: StrandedLot; production: string }): string {
	const root = join(params.stranded.lot.worktree, OTHER_PACKAGE)
	writeFiles({
		root,
		files: {
			'package.json': B_MANIFEST,
			[B_PRODUCTION]: params.production,
			[B_FILE]: B_TEST,
		},
	})
	return root
}

/** `OTHER_PACKAGE` added to the lot's worktree and proven there: both cases red, then green. */
export async function proveOtherPackage(params: { stranded: StrandedLot }): Promise<void> {
	const { stranded } = params
	const cwd = writeOtherPackage({ stranded, production: B_BUGGY })
	await tddIn({ cwd, argv: ['red'], now: B_RED_AT })
	writeOtherPackage({ stranded, production: B_FIXED })
	await tddIn({ cwd, argv: ['green'], now: B_GREEN_AT })
}
