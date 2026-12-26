/**
 * `.dialecte/lot.json`: what the orchestrator declares about the lot in the package root. Never committed
 * (the hand-over and the hygiene leave it out). It holds whether the lot is exempt from the test receipts
 * (`{ "tdd": "exempt: <reason>" }` for a wording, rename or doc-only lot) and the cases it accepts without a
 * red (`"accept": [{ "case": "<file>::<name>", "reason": "..." }]`: a new test of behaviour that already
 * exists, an honest cut of an assertion) and the cases revised at review after their proof
 * (`"revised": [{ "case", "reason" }]`: a red run then records them as revised and freezes them again; the
 * case may also be a file or a glob over files, for every case of them) and the test files whose untitled
 * test calls of the base are gone (`"gone": [{ "file": "<file or glob>", "reason": "..." }]`) and the cases moved after
 * their red (`"moved": [{ "from", "to" }]`: two cases, or a file and the file or glob its cases moved to). Whether an
 * entry names a case or a file is decided here, for `tdd red`, the gate, `tdd status` and the card.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { pairRuns } from '../events/pair-runs.ts'
import { readEvents } from '../events/read-events.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readPackagePrefix } from '../package-path.ts'
import { appendStoreLine, readStoreLines } from '../store/store-lines.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { LOT_FILE } from '../worktree/worktree.constants.ts'
import { CHANGE_UNKNOWN } from './accept-chain.constants.ts'
import {
	acceptEvidenceOf,
	activeLinesOf,
	appendAcceptLine,
	caseHashAtFile,
	fileHashOf,
	hasConfirmedOfOtherVersion,
	lastRedReceiptOf,
	readAcceptLines,
} from './accept-evidence.ts'
import { caseLabel, entryCaseOf, entryNamesLabel, isCaseForm, sameCaseId } from './case-id.ts'
import { matchesGlob } from './match-glob.ts'
import { chainKnownOf, chainReadingOf, movedChainOf, movedSourcesOf } from './moved-chain.ts'
import { readRetiredReds } from './retired-reds.ts'
import { caseHashOfBody } from './select-cases.ts'
import { isTestFile, readLedger } from './tdd-files.ts'
import {
	ACCEPT_EVIDENCE_NONE,
	UNNAMED_LOT,
	PERSON_ACCEPT_FLAG,
	REVISING_STATION,
	UNVERIFIED_ACCEPT_LINE,
	UNVERIFIED_REVISION_LINE,
	UNVERIFIED_WHY,
	CASE_ENTRY_KEYS,
	CASE_LIST_SHAPE,
	GONE_ENTRY_KEYS,
	GONE_LIST_SHAPE,
	GLOB_MAGIC_PATTERN,
	LOT_KEYS,
	MOVED_ENTRY_KEYS,
	MOVED_LIST_SHAPE,
	TDD_EXEMPT_PATTERN,
} from './tdd.constants.ts'

import type { LotEvent } from '../events/event.types.ts'
import type { ReadAcceptancesParams } from './accept-chain.types.ts'
import type { AcceptCurrent, AcceptCurrents, AcceptStoreLine } from './accept-evidence.types.ts'
import type {
	DeclaredCaseEntry,
	LotCaseEntry,
	LotCaseList,
	RevisionStoreLine,
	LotDeclaration,
	LotGoneEntry,
	LotMovedEntry,
	MovedFrom,
	RevisedHelper,
	TddExemption,
	TddLedger,
	TestCaseId,
	UnverifiedKind,
} from './tdd.types.ts'

/** The exemption the lot declares, none, or why the declaration cannot be read. */
export function readTddExemption(root: string): TddExemption {
	const declaration = readLotDeclaration(join(root, LOT_FILE))
	if ('failure' in declaration) return { kind: 'invalid', reason: declaration.failure }
	if (declaration.tdd === undefined) return { kind: 'none' }
	const exempt = TDD_EXEMPT_PATTERN.exec(String(declaration.tdd))
	return exempt && exempt[1].trim()
		? { kind: 'exempt', reason: exempt[1].trim() }
		: {
				kind: 'invalid',
				reason: `${LOT_FILE}: "tdd" must be "exempt: <reason>", not ${JSON.stringify(declaration.tdd)}`,
			}
}

/**
 * The cases the lot accepts without a red, each with the evidence the lot store holds for it now or `unverified` with
 * why (design LEH-SKW 0.1, A1): an entry counts only when the store holds its accept line and the evidence reader
 * (`acceptEvidenceOf`) still finds evidence at the case as it is now (`current`). A run that reaches no lot store
 * (`lotFolder` undefined) verifies none. Or why the declaration or the ledger cannot be read.
 */
export function readAcceptances(
	params: ReadAcceptancesParams,
): DeclaredCaseEntry[] | { failure: string } {
	const { root, lotFolder } = params
	const entries = readDeclaredCases({ path: join(root, LOT_FILE), list: 'accept' })
	if ('failure' in entries || entries.length === 0) return entries
	if (lotFolder === undefined)
		return entries.map((entry) => ({
			...entry,
			unverified: UNVERIFIED_WHY.noLotStore,
			unverifiedKind: 'no-lot-store' as const,
		}))
	const packagePrefix = readPackagePrefix({ root })
	const storeLines = readAcceptLines({ lotFolder, package: packagePrefix })
	const retired = readRetiredReds({ lotFolder, package: packagePrefix })
	// a ledger that does not read is the run's failure, never an empty ledger (row 1 would see no red receipt)
	const readLedgerResult = params.ledger ?? readLedger(root)
	if ('failure' in readLedgerResult) return readLedgerResult
	const ledger: TddLedger = readLedgerResult
	const readRevisionsResult = readRevisions({ root, lotFolder })
	if ('failure' in readRevisionsResult) return readRevisionsResult
	const revisions: DeclaredCaseEntry[] = readRevisionsResult
	const known =
		params.known ??
		chainKnownOf({ ledger, cases: [...params.current.values()].map((value) => value.testCase) })
	function activeOf(entry: LotCaseEntry): AcceptStoreLine[] {
		return activeLinesOf({ storeLines: foldedLinesOf({ storeLines, entry }), label: entry.case })
	}
	function ownOf(entry: DeclaredCaseEntry): DeclaredCaseEntry {
		const lines = activeOf(entry)
		if (!lines.some((line) => line.kind === 'accept'))
			return { ...entry, unverified: UNVERIFIED_WHY.noAcceptLine, unverifiedKind: 'no-accept-line' }
		const named = namedByEntry({ named: params.current, entry: entry.case })
		if (named === undefined)
			return { ...entry, unverified: UNVERIFIED_WHY.notRead, unverifiedKind: 'not-read' }
		return acceptCheckedAt({
			entry,
			lines,
			testCase: named.testCase,
			current: named.current,
			ledger,
			retired,
			revisions,
		})
	}
	function carriedOf(params2: { entry: DeclaredCaseEntry; target: TestCaseId }): DeclaredCaseEntry {
		const { entry, target } = params2
		const carried = { ...entry, case: caseLabel(target), carriedFrom: entry.case }
		const lines = activeOf(entry)
		if (!lines.some((line) => line.kind === 'accept'))
			return {
				...carried,
				unverified: UNVERIFIED_WHY.noAcceptLine,
				unverifiedKind: 'no-accept-line',
			}
		const source = chainReadingOf({ written: entry.case, known })
		const body = params.bodyOf(target)
		const readAt = namedByEntry({ named: params.current, entry: caseLabel(target) })?.current
		// a reader that knows only the file's bytes (the hook, the card) reads the source's lines at the target's file
		const current: AcceptCurrent | undefined =
			body === undefined
				? readAt !== undefined && 'fileHash' in readAt
					? readAt
					: undefined
				: { caseHash: caseHashOfBody({ name: source.name, body }) }
		if (current === undefined)
			return { ...carried, unverified: UNVERIFIED_WHY.notRead, unverifiedKind: 'not-read' }
		return acceptCheckedAt({
			entry: carried,
			lines,
			testCase: { ...source, project: target.project },
			current,
			ledger,
			retired,
			revisions,
			revisedCase: target,
		})
	}
	return entries.flatMap(function verifiedOf(entry): DeclaredCaseEntry[] {
		const targets = carryTargetsOf({
			entry,
			moves: params.moves,
			known,
			inChange: params.inChange,
		})
		if (targets.length === 0) return [ownOf(entry)]
		// a target holding its own entry keeps it (even unverified): the source's entry is dropped for it
		return targets
			.filter(
				(target) =>
					!entries.some((other) => entryNamesLabel({ entry: other.case, testCase: target })),
			)
			.map((target) => carriedOf({ entry, target }))
	})
}

/** The lookup of the test call of a case for a reader that knows no call (the hook, the card). */
export function noBodyOf(): undefined {
	return undefined
}

/**
 * The cases an accept entry travels to: the final targets of the chain out of the entry's case, when that case is absent
 * from the change (a move, never a copy). The walk starts from the accept's one reading, never one per project. None
 * when no listing of the change is known (`CHANGE_UNKNOWN`): fail closed.
 */
function carryTargetsOf(params: {
	entry: LotCaseEntry
	moves: readonly LotMovedEntry[]
	known: readonly TestCaseId[]
	inChange: ReadAcceptancesParams['inChange']
}): TestCaseId[] {
	const { entry, moves, known, inChange } = params
	if (inChange === CHANGE_UNKNOWN || !isCaseForm(entry.case)) return []
	if (inChange.some((testCase) => entryNamesLabel({ entry: entry.case, testCase }))) return []
	const from = chainReadingOf({ written: entry.case, known })
	return movedChainOf({ entries: moves, from, known, inChange }).targets
}

/** An accept entry checked at the case and what it is now: its evidence, or why the store does not back it. */
function acceptCheckedAt(params: {
	entry: DeclaredCaseEntry
	lines: readonly AcceptStoreLine[]
	testCase: TestCaseId
	current: AcceptCurrent
	ledger: TddLedger
	retired: ReturnType<typeof readRetiredReds>
	/** The lot's revised entries, read against the store (`readRevisions`). */
	revisions: readonly DeclaredCaseEntry[]
	/** The case whose revision retires the accept; the case itself when left out (a carried entry names its target). */
	revisedCase?: TestCaseId
}): DeclaredCaseEntry {
	const { entry, lines, testCase, current, ledger, retired } = params
	const label = caseLabel(testCase)
	const evidence = acceptEvidenceOf({
		testCase,
		current,
		ledger,
		storeLines: lines.map((line) => ({ ...line, case: label })),
		retired,
	})
	// a carried accept stands in for no red the target holds itself
	const targetRed =
		params.revisedCase === undefined
			? undefined
			: lastRedReceiptOf({ ledger, testCase: params.revisedCase, retired })
	if ('evidence' in evidence && targetRed === undefined)
		return { ...entry, evidence: evidence.evidence }
	const none =
		targetRed === undefined && 'none' in evidence
			? evidence.none
			: fillMessage({
					template: ACCEPT_EVIDENCE_NONE.hasRed,
					values: { case: label, at: targetRed?.at ?? '', lot: UNNAMED_LOT },
				})
	const changed =
		targetRed === undefined &&
		'caseHash' in current &&
		!lines.some((line) => line.kind === 'accept' && line.caseHash === current.caseHash)
	const hasRed =
		targetRed !== undefined || lastRedReceiptOf({ ledger, testCase, retired }) !== undefined
	const unverifiedKind = unverifiedKindOf({ lines, current, hasRed, changed })
	if (
		isRevisedCase({ revisions: params.revisions, testCase: params.revisedCase ?? testCase }) &&
		retiresAccept({ kind: unverifiedKind, hasRed })
	)
		return { ...entry, unverified: UNVERIFIED_WHY.retiredRevised, unverifiedKind: 'retired' }
	return {
		...entry,
		unverified: changed ? UNVERIFIED_WHY.caseChanged : whyOf({ line: none, label }),
		unverifiedKind,
	}
}

/**
 * Whether an accept the store no longer backs reads retired once its case is revised: another version of the case or
 * a changed file, or no evidence once the revised case holds a red. No evidence with no red (the hash unchanged, the
 * evidence failing for another reason) stays what it is.
 */
function retiresAccept(params: { kind: UnverifiedKind; hasRed: boolean }): boolean {
	return (
		params.kind === 'other-version' ||
		params.kind === 'file-changed' ||
		(params.kind === 'no-evidence' && params.hasRed)
	)
}

/**
 * The case holds a counted, case-form `revised` entry (its revision line present): an accept the store no longer backs
 * reads retired then. A file or glob entry, or a declared entry the store does not back, never retires (the one rule).
 */
export function isRevisedCase(params: {
	revisions: readonly DeclaredCaseEntry[]
	testCase: TestCaseId
}): boolean {
	return (
		findCaseEntry({
			entries: params.revisions.filter(
				(entry) => isCaseForm(entry.case) && entry.unverified === undefined,
			),
			testCase: params.testCase,
			list: 'revised',
		}) !== undefined
	)
}

/**
 * Why the store does not back an accept entry, as a value: another version of the case (the case hash changed, or the
 * file's bytes carry a `confirmed` line of a case hash no accept line has), the file's bytes changed, or no evidence.
 * A case with a red receipt has no evidence to give: `no-evidence`, whatever else changed.
 */
function unverifiedKindOf(params: {
	lines: readonly AcceptStoreLine[]
	current: AcceptCurrent
	hasRed: boolean
	changed: boolean
}): UnverifiedKind {
	const { lines, current } = params
	if (params.hasRed) return 'no-evidence'
	if ('caseHash' in current) return params.changed ? 'other-version' : 'no-evidence'
	if (caseHashAtFile({ lines, fileHash: current.fileHash }) !== undefined) return 'no-evidence'
	return hasConfirmedOfOtherVersion({ lines, fileHash: current.fileHash })
		? 'other-version'
		: 'file-changed'
}

/**
 * The cases the lot declares revised at review, each `unverified` with why when the lot store does not back it (design
 * LEH-SKW A2): an entry counts only when `revisions.jsonl` holds its line and `events.jsonl` the `test-writer` start
 * that line names, the line's time between that start and its end (or no end yet). A run that reaches no lot store
 * verifies none. Or why the declaration cannot be read.
 */
export function readRevisions(params: {
	root: string
	lotFolder: string | undefined
}): DeclaredCaseEntry[] | { failure: string } {
	const { lotFolder } = params
	const entries = readDeclaredCases({ path: join(params.root, LOT_FILE), list: 'revised' })
	if ('failure' in entries || entries.length === 0) return entries
	if (lotFolder === undefined)
		return entries.map((entry) => ({ ...entry, unverified: UNVERIFIED_WHY.noLotStore }))
	const lines = readStoreLines<RevisionStoreLine>({
		file: join(lotFolder, STORE_FILES.revisions),
	}).filter((line) => typeof line.entry === 'string')
	const { runs } = pairRuns({
		events: readEvents({ file: join(lotFolder, STORE_FILES.events) }).events,
	})
	const writerRuns = runs.filter(
		(run) => run.start?.kind === 'station.start' && run.start.station === REVISING_STATION,
	)
	return entries.map(function verifiedOf(entry): DeclaredCaseEntry {
		const why = revisionUnverifiedWhy({ entry, lines, writerRuns })
		return why === undefined ? entry : { ...entry, unverified: why }
	})
}

/** Why the store does not back a revision entry: no line, no such test-writer start, a line outside its run. */
function revisionUnverifiedWhy(params: {
	entry: LotCaseEntry
	lines: readonly RevisionStoreLine[]
	writerRuns: ReadonlyArray<{ start: LotEvent | undefined; end: LotEvent | undefined }>
}): string | undefined {
	const ofEntry = params.lines.filter((line) => line.entry === params.entry.case)
	const removed = ofEntry.map((line) => 'kind' in line && line.kind === 'removed').lastIndexOf(true)
	const line = ofEntry
		.slice(removed + 1)
		.filter(
			(candidate): candidate is Exclude<RevisionStoreLine, { kind: 'removed' }> =>
				!('kind' in candidate),
		)
		.at(-1)
	if (line === undefined) return UNVERIFIED_WHY.noRevisionLine
	const start = line.station?.start
	const run = params.writerRuns.find((candidate) => candidate.start?.at === start)
	if (run === undefined)
		return fillMessage({
			template: UNVERIFIED_WHY.startNotInEvents,
			values: { start: String(start) },
		})
	if (line.at < start)
		return fillMessage({ template: UNVERIFIED_WHY.beforeStart, values: { start, at: line.at } })
	const end = run.end?.at
	if (typeof end === 'string' && end < line.at)
		return fillMessage({ template: UNVERIFIED_WHY.afterEnd, values: { start, end, at: line.at } })
	return undefined
}

/** The store lines whose case is the entry's (`sameCaseId`: curly and straight quotes compared alike), written as the entry. */
export function foldedLinesOf(params: {
	storeLines: readonly AcceptStoreLine[]
	entry: LotCaseEntry
}): AcceptStoreLine[] {
	return params.storeLines.flatMap((line) =>
		sameCaseId({ left: line.case, right: params.entry.case })
			? [{ ...line, case: params.entry.case }]
			: [],
	)
}

/**
 * What a map by case label holds for the case an entry names: exactly, else the one case it names (`entryCaseOf`: its
 * printed label, quotes folded); an entry naming several cases or none reads as none, so a hand-written entry never
 * counts for a case its evidence was not checked at.
 */
function namedByEntry<Value extends { testCase: TestCaseId }>(params: {
	named: ReadonlyMap<string, Value>
	entry: string
}): Value | undefined {
	const exact = params.named.get(params.entry)
	if (exact !== undefined) return exact
	const known = [...params.named.values()].map((value) => value.testCase)
	const named = entryCaseOf({ written: params.entry, known })
	return 'testCase' in named ? params.named.get(caseLabel(named.testCase)) : undefined
}

/** The reader's line without the case it starts with: the why a consumer shows on that case's line. */
function whyOf(params: { line: string; label: string }): string {
	const { line, label } = params
	if (line.startsWith(`${label}: `)) return line.slice(label.length + 2)
	if (line.startsWith(`${label} `)) return line.slice(label.length + 1)
	return line
}

/**
 * The cases the accept entries name, each at its test file's bytes now (nit N6): what a reader that lists no case checks
 * the entries at. Each entry is read among `known` (`entryCaseOf`): an unread one gets no current, so it counts for no
 * case; a file absent leaves its case out. An accept of a case with no receipt at all, whose title ends in a bracketed
 * word (` [x]`), reads as that word's project: the ledger knows no case to name it whole (a narrow edge).
 */
export function fileHashCurrentsOf(params: {
	root: string
	entries: readonly LotCaseEntry[]
	/** The cases the ledger knows (`ledgerCasesOf`). */
	known: readonly TestCaseId[]
	/** The lot's `moved` entries: an accept of a case that left the change is read at the file of the case it moved to. */
	moves: readonly LotMovedEntry[]
	/** The cases of the change now (the hook's judged cases); `CHANGE_UNKNOWN` when no listing is known. */
	inChange: ReadAcceptancesParams['inChange']
}): AcceptCurrents {
	const currents = new Map<string, { testCase: TestCaseId; current: { fileHash: string } }>()
	for (const entry of params.entries) {
		if (!isCaseForm(entry.case)) continue
		// a case that left the change travels: its accept is read at the file of each case it moved to
		const targets = carryTargetsOf({
			entry,
			moves: params.moves,
			known: params.known,
			inChange: params.inChange,
		})
		if (targets.length > 0) {
			for (const target of targets) {
				const fileHash = fileHashOf({ root: params.root, file: target.file })
				if (fileHash !== undefined)
					currents.set(caseLabel(target), { testCase: target, current: { fileHash } })
			}
			continue
		}
		const named = entryCaseOf({ written: entry.case, known: params.known })
		if ('unread' in named) continue
		const testCase = 'testCase' in named ? named.testCase : named.reading
		const fileHash = fileHashOf({ root: params.root, file: testCase.file })
		if (fileHash !== undefined) currents.set(entry.case, { testCase, current: { fileHash } })
	}
	return currents
}

/**
 * After a red or a green run: a `confirmed` line appended to the lot store for each counted accept whose case hash still
 * stands but whose test file's bytes changed since its lines (another case of the file edited), so the readers that
 * know only the file's bytes keep reading it (design LEH-SKW A1). Nothing outside a lot's own worktree.
 */
export function confirmAcceptances(params: {
	root: string
	lotFolder: string | undefined
	/** The counted accept entries of the run. */
	acceptances: readonly DeclaredCaseEntry[]
	current: AcceptCurrents
	/** The test call of a case now: a carried accept is confirmed at its source's name over the target's call. */
	bodyOf: ReadAcceptancesParams['bodyOf']
	/** The one `known` list of the call chain (`chainKnownOf`); the run's cases when left out. */
	known?: readonly TestCaseId[]
	now: Date
}): void {
	const { root, lotFolder } = params
	if (lotFolder === undefined || params.acceptances.length === 0) return
	const packagePath = readPackagePrefix({ root })
	const storeLines = readAcceptLines({ lotFolder, package: packagePath })
	const known = params.known ?? [...params.current.values()].map((value) => value.testCase)
	for (const entry of params.acceptances) {
		const named = namedByEntry({ named: params.current, entry: entry.case })
		if (named === undefined || !('caseHash' in named.current)) continue
		// a carried accept is confirmed under its source's label, at the source's name over the target's call
		const label = entry.carriedFrom ?? entry.case
		const body = entry.carriedFrom === undefined ? undefined : params.bodyOf(named.testCase)
		if (entry.carriedFrom !== undefined && body === undefined) continue
		const caseHash =
			body === undefined
				? named.current.caseHash
				: caseHashOfBody({ name: chainReadingOf({ written: label, known }).name, body })
		const fileHash = fileHashOf({ root, file: named.testCase.file })
		const lines = activeLinesOf({
			storeLines: foldedLinesOf({ storeLines, entry: { ...entry, case: label } }),
			label,
		})
		const standing = lines.some(
			(line) => line.kind !== 'removed' && line.caseHash === caseHash && line.fileHash === fileHash,
		)
		if (fileHash === undefined || standing) continue
		appendAcceptLine({
			lotFolder,
			line: {
				kind: 'confirmed',
				package: packagePath,
				case: label,
				caseHash,
				fileHash,
				at: params.now.toISOString(),
			},
		})
	}
}

/** One line appended to the lot store's `revisions.jsonl`, in one write. */
export function appendRevisionLine(params: { lotFolder: string; line: RevisionStoreLine }): void {
	appendStoreLine({ file: join(params.lotFolder, STORE_FILES.revisions), line: params.line })
}

/** The entries the store backs now: those a reader counts. */
export function verifiedEntriesOf<Entry extends DeclaredCaseEntry>(
	entries: readonly Entry[],
): Entry[] {
	return entries.filter((entry) => entry.unverified === undefined)
}

/**
 * The line a consumer adds to a case an unverified entry of `list` names: `accept without evidence: <why>` or
 * `revised without its test station: <why>`; undefined when none names it.
 */
export function unverifiedNoteOf(params: {
	entries: readonly DeclaredCaseEntry[]
	testCase: TestCaseId
	list: LotCaseList
}): string | undefined {
	const entry = params.entries.find(
		(candidate) =>
			candidate.unverified !== undefined &&
			entryNamesCase({ entry: candidate.case, testCase: params.testCase, list: params.list }),
	)
	if (entry?.unverified === undefined) return undefined
	return fillMessage({
		template: params.list === 'accept' ? UNVERIFIED_ACCEPT_LINE : UNVERIFIED_REVISION_LINE,
		values: { why: entry.unverified },
	})
}

/** The flag of an accept a person signed (`accepted by <who> without evidence`); undefined for any other. */
export function personFlagOf(entry: DeclaredCaseEntry | undefined): string | undefined {
	const who = entry?.evidence?.startsWith('person ')
		? entry.evidence.slice('person '.length)
		: undefined
	return who === undefined
		? undefined
		: fillMessage({ template: PERSON_ACCEPT_FLAG, values: { who } })
}

/** The test files (or globs) whose untitled test calls of the base the lot declares gone, or why the declaration cannot be read. */
export function readGoneEntries(root: string): LotGoneEntry[] | { failure: string } {
	const declaration = readLotDeclaration(join(root, LOT_FILE))
	if ('failure' in declaration) return declaration
	const entries = declaration.gone
	const shape = { failure: `${LOT_FILE}: ${GONE_LIST_SHAPE}` }
	if (entries === undefined) return []
	if (!Array.isArray(entries)) return shape
	for (const entry of entries) {
		const unknown = unknownKeyOf({ entry, known: GONE_ENTRY_KEYS })
		if (unknown)
			return {
				failure: `${LOT_FILE}: unknown key "${unknown}" in a "gone" entry (known: ${GONE_ENTRY_KEYS.join(', ')})`,
			}
		if (!isGoneEntry(entry)) return shape
	}
	return entries as LotGoneEntry[]
}

/** The cases the lot declares moved after their red (`moved`), or why the declaration cannot be read. */
export function readMovedEntries(root: string): LotMovedEntry[] | { failure: string } {
	const declaration = readLotDeclaration(join(root, LOT_FILE))
	if ('failure' in declaration) return declaration
	const entries = declaration.moved
	const shape = { failure: `${LOT_FILE}: ${MOVED_LIST_SHAPE}` }
	if (entries === undefined) return []
	if (!Array.isArray(entries)) return shape
	for (const entry of entries) {
		const unknown = unknownKeyOf({ entry, known: MOVED_ENTRY_KEYS })
		if (unknown)
			return {
				failure: `${LOT_FILE}: unknown key "${unknown}" in a "moved" entry (known: ${MOVED_ENTRY_KEYS.join(', ')})`,
			}
		if (!isMovedEntry(entry)) return shape
	}
	return entries as LotMovedEntry[]
}

/**
 * Every case the `moved` entries carry the receipts of `testCase` from, with its entry, in the entries' order: a case
 * entry whose `to` names the case (its ` [project]` optional), its `from` read among `known`
 * (`chainReadingOf`) in the case's project (a `from` of another project names another case), then
 * the sources of those sources through the entries (`movedSourcesOf`), each once; a
 * file entry whose `to` (a file or a glob) matches the case's file, its `from` the case's name in that file.
 */
export function findMovedFroms(params: {
	entries: readonly LotMovedEntry[]
	testCase: TestCaseId
	/** The cases the ledger knows (`ledgerCasesOf`). */
	known: readonly TestCaseId[]
}): MovedFrom[] {
	const { testCase } = params
	const fileHops = params.entries.flatMap(function fileHopOf(entry): MovedFrom[] {
		if (isCaseForm(entry.to) || !matchesGlob({ path: testCase.file, glob: entry.to })) return []
		return [{ entry, from: { file: entry.from, name: testCase.name, project: testCase.project } }]
	})
	return [
		...fileHops,
		...movedSourcesOf({ entries: params.entries, target: testCase, known: params.known }),
	]
}

/**
 * The entry of the list that names the case: an exact `<file>::<name>` first; for `revised`, then the
 * first file or glob matching the case's file (`accept` is exact only: no acceptance without a red by
 * glob).
 */
export function findCaseEntry<Entry extends LotCaseEntry>(params: {
	entries: readonly Entry[]
	testCase: TestCaseId
	list: LotCaseList
}): Entry | undefined {
	const label = caseLabel(params.testCase)
	return (
		params.entries.find((entry) => entry.case === label) ??
		params.entries.find((entry) => entryNamesCase({ ...params, entry: entry.case }))
	)
}

/**
 * The entry of the list names the case: its printed label, quotes folded (`entryNamesLabel`; an entry naming no project
 * names no case a project runs), or (`revised` only) a file or glob matching its file.
 */
export function entryNamesCase(params: {
	entry: string
	testCase: TestCaseId
	list: LotCaseList
}): boolean {
	if (entryNamesLabel({ entry: params.entry, testCase: params.testCase })) return true
	return (
		params.list === 'revised' && entryNamesFile({ entry: params.entry, file: params.testCase.file })
	)
}

/** An entry with no `::` names files: a path or a glob, relative to the package root, matching the file. */
export function entryNamesFile(params: { entry: string; file: string }): boolean {
	return !isCaseForm(params.entry) && matchesGlob({ path: params.file, glob: params.entry })
}

/**
 * The `revised` entry that names a test helper (test code that is not a test file): the first file or glob
 * entry matching it; a `<file>::<name>` entry never names a helper.
 */
export function revisionOfHelper(params: {
	root: string
	revisions: readonly LotCaseEntry[]
	file: string
}): LotCaseEntry | undefined {
	if (isTestFile(params)) return undefined
	return revisionNaming(params)
}

/**
 * The first verified `revised` file or glob entry naming the case's test file or a file of `changedTestCode`
 * (the changed test code the case depends on); undefined when none does. An exact entry is `findCaseEntry`'s.
 */
export function coveringRevisionOf(params: {
	revisions: readonly LotCaseEntry[]
	testCase: TestCaseId
	changedTestCode: readonly string[]
}): LotCaseEntry | undefined {
	const files = [params.testCase.file, ...params.changedTestCode]
	return params.revisions.find((entry) =>
		files.some((file) => entryNamesFile({ entry: entry.case, file })),
	)
}

/** The first file or glob entry of `revised` matching the file. */
function revisionNaming(params: {
	revisions: readonly LotCaseEntry[]
	file: string
}): LotCaseEntry | undefined {
	return params.revisions.find((entry) => entryNamesFile({ entry: entry.case, file: params.file }))
}

/**
 * The helpers a `revised` entry stands for: a freeze of the ledger lists the helper in `revised` at the
 * hash it froze, the helper is test code changed since the base with that hash now, and an entry names it.
 * The gate and the hand-over card read used helper entries from here.
 */
export function listRevisedHelpers(params: {
	ledger: TddLedger
	/** The test code changed since the base, with its hash now. */
	testCode: ReadonlyMap<string, string>
	revisions: readonly LotCaseEntry[]
}): RevisedHelper[] {
	const used = new Map<string, RevisedHelper>()
	for (const freeze of params.ledger.entries) {
		if (freeze.kind !== 'freeze') continue
		// a freeze's `revised` lists helpers only: the red run that froze them judged each one no test file
		for (const file of freeze.revised ?? []) {
			const entry = revisionNaming({ revisions: params.revisions, file })
			const now = params.testCode.get(file)
			if (entry && now !== undefined && freeze.files[file] === now) used.set(file, { file, entry })
		}
	}
	return [...used.values()]
}

/** The `revised` entry names a helper a red run froze for it (one of `listRevisedHelpers`): the entry is used. */
export function namesRevisedHelper(params: {
	entry: LotCaseEntry
	helpers: readonly RevisedHelper[]
}): boolean {
	return params.helpers.some(({ file }) => entryNamesFile({ entry: params.entry.case, file }))
}

/**
 * The entries of one list of the lot declaration at `path` (the package's `.dialecte/lot.json`, or the
 * `lot.json` a hand-over folder keeps), or why the declaration cannot be read; none when the file is absent.
 */
export function readDeclaredCases(params: {
	path: string
	list: LotCaseList
}): LotCaseEntry[] | { failure: string } {
	const declaration = readLotDeclaration(params.path)
	if ('failure' in declaration) return declaration
	const entries = declaration[params.list]
	const shape = `${LOT_FILE}: ${CASE_LIST_SHAPE.replace('{list}', params.list)}`
	if (entries === undefined) return []
	if (!Array.isArray(entries)) return { failure: shape }
	for (const entry of entries) {
		const unknown = unknownKeyOf({ entry, known: CASE_ENTRY_KEYS })
		if (unknown)
			return {
				failure: `${LOT_FILE}: unknown key "${unknown}" in an "${params.list}" entry (known: ${CASE_ENTRY_KEYS.join(', ')})`,
			}
		if (!isCaseEntry(entry)) return { failure: shape }
	}
	return entries as LotCaseEntry[]
}

/** The lot declaration at `path` (empty when the file is absent), or why it cannot be read: not JSON, not an object, an unknown key. */
export function readLotDeclaration(path: string): LotDeclaration | { failure: string } {
	if (!existsSync(path)) return {}
	let declaration: LotDeclaration
	try {
		declaration = JSON.parse(readFileSync(path, 'utf8')) as LotDeclaration
	} catch (error) {
		return { failure: `${LOT_FILE}: not JSON (${(error as Error).message})` }
	}
	if (typeof declaration !== 'object' || declaration === null || Array.isArray(declaration))
		return { failure: `${LOT_FILE}: an object is expected` }
	const unknown = Object.keys(declaration).find((key) => !LOT_KEYS.includes(key))
	if (unknown)
		return { failure: `${LOT_FILE}: unknown key "${unknown}" (known: ${LOT_KEYS.join(', ')})` }
	return declaration
}

function isCaseEntry(entry: unknown): entry is LotCaseEntry {
	if (typeof entry !== 'object' || entry === null) return false
	const { case: name, reason } = entry as Record<string, unknown>
	return typeof name === 'string' && typeof reason === 'string' && reason.trim() !== ''
}

function isMovedEntry(entry: unknown): entry is LotMovedEntry {
	if (typeof entry !== 'object' || entry === null) return false
	const { from, to, reason } = entry as Record<string, unknown>
	return (
		typeof from === 'string' &&
		typeof to === 'string' &&
		typeof reason === 'string' &&
		reason.trim() !== '' &&
		from !== '' &&
		to !== '' &&
		isCaseForm(from) === isCaseForm(to) &&
		(isCaseForm(from) || !GLOB_MAGIC_PATTERN.test(from))
	)
}

function isGoneEntry(entry: unknown): entry is LotGoneEntry {
	if (typeof entry !== 'object' || entry === null) return false
	const { file, reason } = entry as Record<string, unknown>
	return (
		typeof file === 'string' && file !== '' && typeof reason === 'string' && reason.trim() !== ''
	)
}

/** The first key of an entry that its list does not know. */
function unknownKeyOf(params: { entry: unknown; known: readonly string[] }): string | undefined {
	const { entry } = params
	return typeof entry === 'object' && entry !== null
		? Object.keys(entry).find((key) => !params.known.includes(key))
		: undefined
}
