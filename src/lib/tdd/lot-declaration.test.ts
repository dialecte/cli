import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	EDITED_FILE_HASH,
	THIRD_FILE_HASH,
	NOW_HASH,
	FILE_HASH,
	OTHER_HASH,
	RED_AT,
	TEST_CASE,
	LABEL,
	FILE,
	ACCEPT_REASON,
} from '../../../test/accept-standing-fixtures.constants.ts'
import {
	acceptLineOf,
	confirmedLineOf,
	ledgerOf,
	receiptOf,
} from '../../../test/accept-standing-fixtures.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { appendAcceptLine, fileHashOf } from './accept-evidence.ts'
import {
	fileHashCurrentsOf,
	findCaseEntry,
	readAcceptances,
	readGoneEntries,
	readTddExemption,
} from './lot-declaration.ts'
import { ACCEPT_EVIDENCE_NONE, UNVERIFIED_WHY } from './tdd.constants.ts'

import { describe, expect, it } from 'vitest'

import type { AcceptCurrent, AcceptStoreLine } from './accept-evidence.types.ts'
import type { TddLedger, TestCaseId, UnverifiedKind } from './tdd.types.ts'

/** The `<why>` of an entry read where no lot store is reachable (design LEH-SKW A1: never counted). */
const NO_LOT_STORE = 'no lot store is reachable from this package'

/** A package root whose lot file holds `declaration`. */
function rootWith(declaration: unknown): string {
	const root = temporaryFolder('dialecte-lot-')
	mkdirSync(join(root, '.dialecte'))
	writeFileSync(join(root, '.dialecte/lot.json'), JSON.stringify(declaration))
	return root
}

describe('the lot file is strict', () => {
	it('an unknown top-level key ("acept") → refused, naming it', () => {
		expect(
			readAcceptances({ root: rootWith({ acept: [] }), lotFolder: undefined, current: new Map() }),
		).toEqual({
			failure:
				'.dialecte/lot.json: unknown key "acept" (known: tdd, accept, revised, gone, moved, mutation)',
		})
		expect(readTddExemption(rootWith({ tdd: 'exempt: a rename', acept: [] }))).toEqual({
			kind: 'invalid',
			reason:
				'.dialecte/lot.json: unknown key "acept" (known: tdd, accept, revised, gone, moved, mutation)',
		})
	})

	it('an unknown key in an accept entry → refused, naming it', () => {
		expect(
			readAcceptances({
				root: rootWith({ accept: [{ case: 'a.test.ts::a', reason: 'r', reasn: 'x' }] }),
				lotFolder: undefined,
				current: new Map(),
			}),
		).toEqual({
			failure: '.dialecte/lot.json: unknown key "reasn" in an "accept" entry (known: case, reason)',
		})
	})

	it('"exempt:" with an empty reason → refused', () => {
		expect(readTddExemption(rootWith({ tdd: 'exempt:  ' }))).toEqual({
			kind: 'invalid',
			reason: '.dialecte/lot.json: "tdd" must be "exempt: <reason>", not "exempt:  "',
		})
	})

	it('a well-formed file → its exemption and acceptances, an accept read with no lot store unverified', () => {
		const root = rootWith({
			tdd: 'exempt: a rename',
			accept: [{ case: 'a.test.ts::a', reason: 'r' }],
		})

		expect(readTddExemption(root)).toEqual({ kind: 'exempt', reason: 'a rename' })
		// a run that reaches no lot store and knows no case reads the entry unverified
		expect(readAcceptances({ root, lotFolder: undefined, current: new Map() })).toEqual([
			{
				case: 'a.test.ts::a',
				reason: 'r',
				unverified: NO_LOT_STORE,
				unverifiedKind: 'no-lot-store',
			},
		])
	})
})

/** A case a run read, at its hashes now. */
type AcceptCurrentCase = { testCase: TestCaseId; current: AcceptCurrent }

type KindRow = {
	lines: AcceptStoreLine[]
	current: AcceptCurrent
	ledger: TddLedger
	kind: UnverifiedKind
	/** The `unverified` text, which stays as it is today. */
	why: string
}

/** The `<why>` of each kind: the text stays as it is today. */
const CHANGED = UNVERIFIED_WHY.caseChanged
const NO_LINE = UNVERIFIED_WHY.noAcceptLine
const FILE_CHANGED = fillMessage({
	template: ACCEPT_EVIDENCE_NONE.fileChanged,
	values: { case: LABEL },
}).slice(`${LABEL}: `.length)

const NO_RECEIPTS = ledgerOf([])

const KIND_ROWS: Record<string, KindRow> = {
	'V1: the case hash changed and no line stands at it → other-version': {
		lines: [acceptLineOf({ evidence: 'base', caseHash: OTHER_HASH, fileHash: FILE_HASH })],
		current: { caseHash: NOW_HASH },
		ledger: NO_RECEIPTS,
		kind: 'other-version',
		why: CHANGED,
	},
	'V3 by bytes: a confirmed line at the file bytes for a case hash no accept line has → other-version':
		{
			lines: [
				acceptLineOf({ evidence: 'base', caseHash: OTHER_HASH, fileHash: FILE_HASH }),
				confirmedLineOf({ caseHash: NOW_HASH, fileHash: EDITED_FILE_HASH }),
			],
			current: { fileHash: EDITED_FILE_HASH },
			ledger: NO_RECEIPTS,
			kind: 'other-version',
			why: FILE_CHANGED,
		},
	'V2: an accept line, none at the file bytes and no confirmed line → file-changed': {
		lines: [acceptLineOf({ evidence: 'base', caseHash: OTHER_HASH, fileHash: FILE_HASH })],
		current: { fileHash: EDITED_FILE_HASH },
		ledger: NO_RECEIPTS,
		kind: 'file-changed',
		why: FILE_CHANGED,
	},
	'V2: an accept line and a confirmed line at other bytes only → file-changed': {
		lines: [
			acceptLineOf({ evidence: 'base', caseHash: OTHER_HASH, fileHash: FILE_HASH }),
			confirmedLineOf({ caseHash: NOW_HASH, fileHash: THIRD_FILE_HASH }),
		],
		current: { fileHash: EDITED_FILE_HASH },
		ledger: NO_RECEIPTS,
		kind: 'file-changed',
		why: FILE_CHANGED,
	},
	'V1 with a red receipt of the case → no-evidence (no red can give it evidence)': {
		lines: [acceptLineOf({ evidence: 'base', caseHash: OTHER_HASH, fileHash: FILE_HASH })],
		current: { caseHash: NOW_HASH },
		ledger: ledgerOf([receiptOf({ kind: 'red', caseHash: OTHER_HASH, at: RED_AT })]),
		kind: 'no-evidence',
		why: CHANGED,
	},
	'no accept line in the store → no-accept-line': {
		lines: [],
		current: { caseHash: NOW_HASH },
		ledger: NO_RECEIPTS,
		kind: 'no-accept-line',
		why: NO_LINE,
	},
}

describe('readAcceptances: the structured kind of an unverified entry', () => {
	for (const [name, row] of Object.entries(KIND_ROWS))
		it(name, () => {
			const root = rootWith({ accept: [{ case: LABEL, reason: ACCEPT_REASON }] })
			const lotFolder = temporaryFolder('dialecte-lot-store-')
			for (const line of row.lines) appendAcceptLine({ lotFolder, line })

			const read = readAcceptances({
				root,
				lotFolder,
				current: new Map([[LABEL, { testCase: TEST_CASE, current: row.current }]]),
				ledger: row.ledger,
			})

			expect(read).toEqual([
				{
					case: LABEL,
					reason: ACCEPT_REASON,
					unverified: row.why,
					unverifiedKind: row.kind,
				},
			])
		})
})

describe('the gone entries of the lot file', () => {
	it('"gone" entries naming a file and a glob, each with a reason → read as written', () => {
		const gone = [
			{ file: 'src/add.test.ts', reason: 'the table call was rewritten' },
			{ file: 'scripts/**/*.test.ts', reason: 'the loops were merged' },
		]

		expect(readGoneEntries(rootWith({ gone }))).toEqual(gone)
	})

	it('no "gone" key → no entry', () => {
		expect(readGoneEntries(rootWith({ tdd: 'exempt: a rename' }))).toEqual([])
	})

	for (const [name, gone] of Object.entries({
		'an entry without a reason': [{ file: 'src/add.test.ts' }],
		'an entry with an empty reason': [{ file: 'src/add.test.ts', reason: ' ' }],
		'an entry without a file': [{ reason: 'r' }],
		'an entry whose file is not a string': [{ file: 3, reason: 'r' }],
		'not a list': { file: 'src/add.test.ts', reason: 'r' },
	}))
		it(`${name} → refused with the shape of a "gone" entry`, () => {
			expect(readGoneEntries(rootWith({ gone }))).toEqual({
				failure:
					'.dialecte/lot.json: each "gone" entry must be { "file": "<file or glob>", "reason": "<why>" }',
			})
		})

	it('an entry naming a case instead of a file → refused, naming the unknown key "case"', () => {
		expect(
			readGoneEntries(rootWith({ gone: [{ case: 'src/add.test.ts::a', reason: 'r' }] })),
		).toEqual({
			failure: expect.stringMatching(
				/^\.dialecte\/lot\.json: unknown key "case" in an? "gone" entry \(known: file, reason\)$/,
			),
		})
	})

	it('an unknown key in a gone entry → refused, naming it and the known keys', () => {
		expect(
			readGoneEntries(rootWith({ gone: [{ file: 'src/add.test.ts', reason: 'r', reasn: 'x' }] })),
		).toEqual({
			failure: expect.stringMatching(
				/^\.dialecte\/lot\.json: unknown key "reasn" in an? "gone" entry \(known: file, reason\)$/,
			),
		})
	})
})

/** The entry a hand-written lot file names with no project, for a file two projects run. */
const WHOLE_ENTRY = `${FILE}::a`
const PROJECT_CASES: AcceptCurrentCase[] = ['p1', 'p2'].map((project) => ({
	testCase: { file: FILE, name: 'a', project },
	current: { caseHash: NOW_HASH, fileHash: FILE_HASH },
}))

describe('readAcceptances: an entry naming no project', () => {
	it('names a case two projects run → not-read, neither project accepted', () => {
		const root = rootWith({ accept: [{ case: WHOLE_ENTRY, reason: ACCEPT_REASON }] })
		const lotFolder = temporaryFolder('dialecte-lot-store-')
		appendAcceptLine({
			lotFolder,
			line: { ...acceptLineOf({ evidence: 'base', caseHash: NOW_HASH }), case: WHOLE_ENTRY },
		})

		const read = readAcceptances({
			root,
			lotFolder,
			current: new Map(
				PROJECT_CASES.map((entry) => [`${FILE}::a [${entry.testCase.project}]`, entry]),
			),
			ledger: ledgerOf([]),
		})

		expect(read).toEqual([
			{
				case: WHOLE_ENTRY,
				reason: ACCEPT_REASON,
				unverified: UNVERIFIED_WHY.notRead,
				unverifiedKind: 'not-read',
			},
		])
	})
})

describe('an entry naming no project, for a case two projects run, is read for neither', () => {
	it('readAcceptances at the file bytes (fileHashCurrentsOf), a person accept line of the entry → not-read, neither project accepted', () => {
		const root = rootWith({ accept: [{ case: WHOLE_ENTRY, reason: ACCEPT_REASON }] })
		mkdirSync(join(root, 'src/dataflow'), { recursive: true })
		writeFileSync(join(root, FILE), "it('a', () => {})\n")
		const lotFolder = temporaryFolder('dialecte-lot-store-')
		const fileHash = fileHashOf({ root, file: FILE })
		appendAcceptLine({
			lotFolder,
			line: {
				...acceptLineOf({ evidence: 'person', caseHash: NOW_HASH, fileHash }),
				case: WHOLE_ENTRY,
			},
		})
		const known = PROJECT_CASES.map((entry) => entry.testCase)

		const read = readAcceptances({
			root,
			lotFolder,
			current: fileHashCurrentsOf({
				root,
				entries: [{ case: WHOLE_ENTRY, reason: ACCEPT_REASON }],
				known,
			}),
			ledger: ledgerOf(
				known.map((testCase) => ({
					...receiptOf({ kind: 'red', caseHash: NOW_HASH, at: RED_AT }),
					...testCase,
				})),
			),
		})

		expect(read).toEqual([
			{
				case: WHOLE_ENTRY,
				reason: ACCEPT_REASON,
				unverified: UNVERIFIED_WHY.notRead,
				unverifiedKind: 'not-read',
			},
		])
	})

	it.each(['accept', 'revised'] as const)(
		'findCaseEntry, a verified %s entry as its reader returns it, the case of each project → no entry for either',
		(list) => {
			const entries = [{ case: WHOLE_ENTRY, reason: ACCEPT_REASON }]

			const found = PROJECT_CASES.map(({ testCase }) => findCaseEntry({ entries, testCase, list }))

			expect(found).toEqual([undefined, undefined])
		},
	)
})
