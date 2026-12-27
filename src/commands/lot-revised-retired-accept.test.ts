/**
 * An accept of a case the lot declares revised (counted, case form) reads retired once the store no longer backs it:
 * nothing is written, an accept the hash still backs stays verified, and `lot accept --remove` removes it as ever.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { lotCommand } from '../../test/lot-command.ts'
import { NO_CARRY } from '../../test/no-carry.constants.ts'
import {
	FAILING_EDIT_ASSERTION,
	ORIGINAL_ASSERTION,
	PASSING_EDIT_ASSERTION,
	RETIRED_ACCEPT_REASON,
	RETIRED_CASE,
	RETIRED_FILE,
	RETIRED_GATE_CONFIG,
	RETIRED_LABEL,
	RETIRED_NOW,
	RETIRED_PRODUCTION,
	RETIRED_REVISED_WHY,
	RETIRED_REVISION_REASON,
	RETIRED_STORED_REASON,
} from '../../test/revised-retired-accept.constants.ts'
import { writeFiles } from '../../test/scratch-repository.ts'
import {
	acceptOnEvidence,
	createLotVitestPackage,
	lotVerbIn,
	reviseInStation,
} from '../../test/tdd-store-lot-package.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readAcceptLines } from '../lib/tdd/accept-evidence.ts'
import { acceptStandingOf } from '../lib/tdd/accept-standing.ts'
import { countingReceipts } from '../lib/tdd/counting-receipts.ts'
import { readAcceptances, readRevisions } from '../lib/tdd/lot-declaration.ts'
import { ledgerPath, readLedger } from '../lib/tdd/tdd-files.ts'
import { readCaseHashes } from '../lib/tdd/tdd-state.ts'
import { UNVERIFIED_WHY, WRITTEN_AFTER_CODE } from '../lib/tdd/tdd.constants.ts'
import { runTdd } from './tdd.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { AcceptStanding } from '../lib/tdd/accept-standing.types.ts'
import type { DeclaredCaseEntry, TddLedger } from '../lib/tdd/tdd.types.ts'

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
	return runTdd({ cwd: params.cwd, argv: params.argv, now: () => RETIRED_NOW })
}

type Staging = {
	/** What the lot's `revised` list holds when the rows read: nothing, the case, or the case declared then removed. */
	revise: 'none' | 'kept' | 'removed' | 'file' | 'declared-only'
	/** The assertion the case holds when the rows read. */
	assertion: string
	/** A `tdd red` runs after the edit and the revision. */
	red?: true
	/** The ledger loses its `refused` receipts: the accept line stays, the base verdict that backed it is gone. */
	dropRefusals?: true
	laterBaseFailure?: true
}

/**
 * A lot whose worktree holds one case that passes on the base, accepted on its base verdict (the accept line is in the
 * store, the accepted receipt in the ledger), then the revision and the edit `staging` says.
 */
async function acceptedLot(staging: Staging) {
	const { root, lot } = createLotVitestPackage({
		dialecte: RETIRED_GATE_CONFIG,
		files: { 'src/add.ts': RETIRED_PRODUCTION },
	})
	writeFiles({ root, files: { [RETIRED_FILE]: testText(ORIGINAL_ASSERTION) } })
	await tdd({ cwd: root, argv: ['red'] })
	await acceptOnEvidence({
		root,
		testCase: RETIRED_LABEL,
		reason: RETIRED_ACCEPT_REASON,
		now: RETIRED_NOW,
	})
	await tdd({ cwd: root, argv: ['red'] })
	await reviseThenEdit({ root, lot, staging })
	return { root, lot }
}

async function reviseThenEdit(params: {
	root: string
	lot: Parameters<typeof reviseInStation>[0]['lot']
	staging: Staging
}): Promise<void> {
	const { root, lot, staging } = params
	if (staging.revise === 'declared-only') {
		// a revised entry in the lot file with no revision line in the store: declared, never counted
		const lotFile = join(root, '.dialecte', 'lot.json')
		const declaration = JSON.parse(readFileSync(lotFile, 'utf8'))
		writeFileSync(
			lotFile,
			JSON.stringify({
				...declaration,
				revised: [{ case: RETIRED_LABEL, reason: RETIRED_REVISION_REASON }],
			}),
		)
	} else if (staging.revise !== 'none')
		await reviseInStation({
			root,
			lot,
			entries: [
				{
					case: staging.revise === 'file' ? RETIRED_FILE : RETIRED_LABEL,
					reason: RETIRED_REVISION_REASON,
				},
			],
		})
	if (staging.revise === 'removed')
		await lotVerbIn({
			root,
			argv: ['revised', '--remove', RETIRED_LABEL],
			now: RETIRED_NOW,
		})
	writeFiles({ root, files: { [RETIRED_FILE]: testText(staging.assertion) } })
	if (staging.red) await tdd({ cwd: root, argv: ['red'] })
	if (staging.dropRefusals || staging.laterBaseFailure) rewriteRefusals({ root, staging })
}

/** The ledger without its `refused` receipts, or with the last again, later: it fails on the lot base. */
function rewriteRefusals(params: { root: string; staging: Staging }): void {
	const { root, staging } = params
	const ledger = readLedger(root)
	if ('failure' in ledger) throw new Error(ledger.failure)
	const last = ledger.entries.filter((receipt) => receipt.kind === 'refused').at(-1)
	const entries = staging.laterBaseFailure
		? [...ledger.entries, { ...last, reason: WRITTEN_AFTER_CODE, at: '2099-01-01T00:00:00.000Z' }]
		: ledger.entries.filter((receipt) => receipt.kind !== 'refused')
	writeFileSync(ledgerPath(root), JSON.stringify({ ...ledger, entries }))
}

/** What a reader of the lot sees now: the accept entries as `readAcceptances` returns them, and the case's standing. */
async function readNow(params: { root: string; lotFolder: string }) {
	const { root, lotFolder } = params
	const listing = await readCaseHashes({ root })
	if ('failure' in listing) throw new Error(listing.failure)
	const hashed = listing.hashes.get(RETIRED_LABEL)
	if (hashed === undefined) throw new Error(`no case ${RETIRED_LABEL} in the change`)
	const ledger: TddLedger | { failure: string } = readLedger(root)
	if ('failure' in ledger) throw new Error(ledger.failure)
	const read = readAcceptances({
		root,
		lotFolder,
		current: new Map([
			[RETIRED_LABEL, { testCase: hashed.testCase, current: { caseHash: hashed.caseHash } }],
		]),
		ledger,
		...NO_CARRY,
	})
	if ('failure' in read) throw new Error(read.failure)
	const revisions = readRevisions({ root, lotFolder })
	if ('failure' in revisions) throw new Error(revisions.failure)
	const standing: AcceptStanding = acceptStandingOf({
		testCase: RETIRED_CASE,
		caseHash: hashed.caseHash,
		declared: read,
		counting: countingReceipts({
			ledger,
			testCase: RETIRED_CASE,
			acceptances: read,
			revisions,
			retired: [],
		}).counting,
		proven: false,
	})
	return { entries: read, standing }
}

/** The lot file's text and the store's accept lines: what a read of the accepts must leave as it found it. */
function writtenOf(params: { root: string; lotFolder: string }) {
	return {
		lotFile: readFileSync(join(params.root, '.dialecte', 'lot.json'), 'utf8'),
		acceptLines: readAcceptLines({ lotFolder: params.lotFolder, package: '' }),
	}
}

/** The entry the lot file holds for the accepted case, backed by the store. */
const VERIFIED_ENTRY: DeclaredCaseEntry = {
	case: RETIRED_LABEL,
	reason: RETIRED_STORED_REASON,
	evidence: 'base',
}

/** The entry once the case is revised and the store no longer backs the accept. */
const RETIRED_ENTRY: DeclaredCaseEntry = {
	case: RETIRED_LABEL,
	reason: RETIRED_STORED_REASON,
	unverified: RETIRED_REVISED_WHY,
	unverifiedKind: 'retired',
}

/** The entry once the case is edited and no counted case-form revision retires it: another version of the case. */
const OTHER_VERSION_ENTRY: DeclaredCaseEntry = {
	case: RETIRED_LABEL,
	reason: RETIRED_STORED_REASON,
	unverified: UNVERIFIED_WHY.caseChanged,
	unverifiedKind: 'other-version',
}

// the lot workspaces stub XDG_STATE_HOME into the test's folder; restored after each case
afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe(
	'an accept of a revised case, read by readAcceptances',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('a revised case edited after its accept (other-version) → the entry reads retired: revised, nothing written', async () => {
			const { root, lot } = await acceptedLot({
				revise: 'kept',
				assertion: PASSING_EDIT_ASSERTION,
			})
			const before = writtenOf({ root, lotFolder: lot.lotFolder })

			const read = await readNow({ root, lotFolder: lot.lotFolder })

			expect({
				entries: read.entries,
				written: writtenOf({ root, lotFolder: lot.lotFolder }),
			}).toEqual({
				entries: [RETIRED_ENTRY],
				written: before,
			})
		})

		it('a no-accept-line entry on a revised case → stays unverified for the missing line, not retired', async () => {
			const { root, lot } = createLotVitestPackage({
				dialecte: RETIRED_GATE_CONFIG,
				files: { 'src/add.ts': RETIRED_PRODUCTION },
			})
			writeFiles({
				root,
				files: { [RETIRED_FILE]: testText(PASSING_EDIT_ASSERTION) },
			})
			writeFileSync(
				join(root, '.dialecte', 'lot.json'),
				JSON.stringify({
					accept: [{ case: RETIRED_LABEL, reason: RETIRED_ACCEPT_REASON }],
				}),
			)
			await reviseInStation({
				root,
				lot,
				entries: [{ case: RETIRED_LABEL, reason: RETIRED_REVISION_REASON }],
			})

			const read = await readNow({ root, lotFolder: lot.lotFolder })

			expect(read.entries).toEqual([
				{
					case: RETIRED_LABEL,
					reason: RETIRED_ACCEPT_REASON,
					unverified: UNVERIFIED_WHY.noAcceptLine,
					unverifiedKind: 'no-accept-line',
				},
			])
		})
	},
)

type StandingRow = {
	staging: Staging
	entries: DeclaredCaseEntry[]
	standing: AcceptStanding
}

const STANDING_ROWS: Record<string, StandingRow> = {
	'revised before the edit, the hash unchanged → the accept counts': {
		staging: { revise: 'kept', assertion: ORIGINAL_ASSERTION },
		entries: [VERIFIED_ENTRY],
		standing: 'counts',
	},
	'revised, then edited → the accept is retired': {
		staging: { revise: 'kept', assertion: PASSING_EDIT_ASSERTION },
		entries: [RETIRED_ENTRY],
		standing: 'retired',
	},
	'revised, edited and the edit red → the accept is retired, the red included': {
		staging: { revise: 'kept', assertion: FAILING_EDIT_ASSERTION, red: true },
		entries: [RETIRED_ENTRY],
		standing: 'retired',
	},
	'revised, then the revision removed, the hash unchanged → the accept stays verified and counts': {
		staging: { revise: 'removed', assertion: ORIGINAL_ASSERTION },
		entries: [VERIFIED_ENTRY],
		standing: 'counts',
	},
	'a revised entry naming the file, then edited → not case form, the accept stays other-version': {
		staging: { revise: 'file', assertion: PASSING_EDIT_ASSERTION },
		entries: [OTHER_VERSION_ENTRY],
		standing: 'other-version',
	},
	'a revised entry declared in the lot file with no revision line in the store (never counted), then edited → the accept stays other-version':
		{
			staging: { revise: 'declared-only', assertion: PASSING_EDIT_ASSERTION },
			entries: [OTHER_VERSION_ENTRY],
			standing: 'other-version',
		},
	'revised, the revision removed (not counted), then edited → the accept stays other-version': {
		staging: { revise: 'removed', assertion: PASSING_EDIT_ASSERTION },
		entries: [OTHER_VERSION_ENTRY],
		standing: 'other-version',
	},
}

describe(
	'acceptStandingOf an accept of a revised case',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		for (const [name, row] of Object.entries(STANDING_ROWS))
			it(name, async () => {
				const { root, lot } = await acceptedLot(row.staging)

				const read = await readNow({ root, lotFolder: lot.lotFolder })

				expect(read).toEqual({ entries: row.entries, standing: row.standing })
			})
	},
)

describe(
	'acceptStandingOf an accept of a revised case whose evidence fails with the hash unchanged',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('revised, hash unchanged, the refusals lost → the accept line answers alone and counts', async () => {
			const { root, lot } = await acceptedLot({
				revise: 'kept',
				assertion: ORIGINAL_ASSERTION,
				dropRefusals: true,
			})

			const read = await readNow({ root, lotFolder: lot.lotFolder })

			expect(read).toEqual({ entries: [VERIFIED_ENTRY], standing: 'counts' })
		})

		it('revised, hash unchanged, a later base failure, no red → no-evidence, not retired', async () => {
			const { root, lot } = await acceptedLot({
				revise: 'kept',
				assertion: ORIGINAL_ASSERTION,
				laterBaseFailure: true,
			})

			const read = await readNow({ root, lotFolder: lot.lotFolder })

			expect({
				kinds: read.entries.map((entry) => entry.unverifiedKind),
				standing: read.standing,
			}).toEqual({ kinds: ['no-evidence'], standing: 'unbacked' })
		})
	},
)

describe(
	'lot accept --remove of an accept that reads retired',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('revised and edited → removes the entry as ever, the lot file holds no accept for the case', async () => {
			const { root, lot } = await acceptedLot({
				revise: 'kept',
				assertion: PASSING_EDIT_ASSERTION,
			})

			const removed = await lotCommand({
				cwd: root,
				argv: ['accept', '--remove', RETIRED_LABEL],
				now: RETIRED_NOW,
			})

			const read = await readNow({ root, lotFolder: lot.lotFolder })
			expect({
				exitCode: removed.exitCode,
				output: removed.output,
				entries: read.entries,
			}).toEqual({
				exitCode: 0,
				output: `lot: ${join(root, '.dialecte', 'lot.json')} written: removed accept ${RETIRED_LABEL} (${RETIRED_STORED_REASON})`,
				entries: [],
			})
		})
	},
)
