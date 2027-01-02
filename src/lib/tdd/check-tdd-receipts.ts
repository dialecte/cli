import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { closestNames } from '../closest-names.ts'
import { listRepositoryFiles, readHeadOrNone } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readPackagePrefix } from '../package-path.ts'
import { shellWord } from '../shell-quote.ts'
import { LOT_FILE } from '../worktree/worktree.constants.ts'
import { acceptStandingNoteOf } from './accept-standing.ts'
import { caseLabel, isCaseForm, nearestCaseIds } from './case-id.ts'
import { shortMessage } from './classify-failure.ts'
import { receiptsOf, restsOnRollback } from './counting-receipts.ts'
import { writtenLinesOf } from './duplicate-case-ids.ts'
import { FILE_OPEN_REASON } from './file-freeze.constants.ts'
import { openFileLinesOf } from './file-freeze.ts'
import { ledgerRedFilesOf, unaccountedLine } from './green-books.ts'
import {
	entryNamesCase,
	entryNamesFile,
	findCaseEntry,
	listRevisedHelpers,
	namesRevisedHelper,
	personFlagOf,
	readDeclaredCases,
	readGoneEntries,
	readMovedEntries,
	readTddExemption,
	verifiedEntriesOf,
} from './lot-declaration.ts'
import { movedLines } from './moved-cases.ts'
import { supersededLinesOf } from './moved-entry-use.ts'
import { ORPHANED_REDS_REASON } from './orphaned-reds.constants.ts'
import { readPackageDeclaration } from './package-declaration.ts'
import { namesRedOnBaseCase } from './red-on-base-entries.ts'
import { readRetiredRedsOf, withoutRetired } from './retired-reds.ts'
/**
 * The `tdd` step of `dialecte gate`: every test-code file changed since the base (HEAD: the uncommitted
 * lot; a `--base` ref or `--full`: the whole branch) is as the red run that last froze it left it, and
 * every case of the change holds a red receipt and a later green one (or passed at a red run as the same
 * case as at the base, accepted or revised by the lot file, each with its reason shown; a helper a red run
 * froze for a `revised` entry is shown with its reason too). The flags of the receipts, the receipts the
 * read rule skips (one line per case), the moved cases (one line per source), the cases the change deletes
 * (the untitled test calls the lot file declares gone, with its reason) and the entries of the lot file
 * nothing used are shown for the review. A lot the orchestrator
 * declared exempt in `.dialecte/lot.json` passes with its reason and what the change touches; a package
 * that does not test with vitest, touches no test code of another runner (`node:test`, pytest) and whose own
 * receipts hold no red skips the step.
 */
import { acceptedOnlyHelperLinesOf } from './route-notes.ts'
import { resolveTddBase, shortCommitOf } from './tdd-base.ts'
import {
	countChangedFiles,
	readSyncOutputs,
	hashChangedTestCode,
	isPackageTestCode,
	isTestFile,
	listChangedSince,
	listChangedTestFiles,
	listDeletedSince,
	listDeletedTestFiles,
	listMovedTestFilePairs,
	listMovedTestFiles,
	listRenamedTestFilePairs,
	provenElsewhereLines,
	readAtBase,
	readLedger,
	unnamedReceiptsLines,
} from './tdd-files.ts'
import {
	findingLine,
	movesLines,
	readTddStateWithProofs,
	skippedReceiptsLine,
} from './tdd-state.ts'
import {
	DUPLICATE_GATE_REASON,
	DUPLICATE_LABEL,
	DUPLICATE_LINES_DETAIL,
	MOVED_ENTRY_NOT_NEEDED,
	RED_ON_BASE_FLAG,
	TDD_BASE_LINE,
	TDD_NEXT_STEPS,
	UNUSED_ENTRY_CLOSEST,
	UNUSED_ENTRY_CLOSEST_LIMIT,
	UNUSED_ENTRY_REMOVE,
	VITEST_PACKAGE,
} from './tdd.constants.ts'
import { changedTestCodeOf } from './test-code-presence.ts'
import { runnerOf } from './test-runner.ts'
import { readVitestConfigs } from './vitest-configs.ts'
import { zeroCaseLines } from './zero-case-verdict.ts'

import type { PackageJson } from '../package-json.types.ts'
import type { PackageDeclaration, PackageDeclarationRead } from './package-declaration.types.ts'
import type {
	CaseStatusLine,
	JudgedCase,
	SyncOutputs,
	TddBase,
	TddCheck,
	TddLedger,
	TddState,
	TestCaseId,
	VitestConfigs,
} from './tdd.types.ts'
import type { TestCodePresence } from './test-code-presence.types.ts'

export async function checkTddReceipts(params: {
	root: string
	packageJson: PackageJson
	/** `--base <ref>`: measured from where HEAD left it. */
	ref?: string
	/**
	 * `--full` / `--release` / the hook: the whole lot, measured from the lot base, its base line shown under the step.
	 * Left out (`gate --fast`): the uncommitted work, measured from HEAD with no base to resolve (no git spawn).
	 */
	measureLot?: boolean
	/** The lot base the caller already resolved (the gate's own): used as it is, nothing resolved again. */
	base?: TddBase
	/** The sync outputs the caller already read for its run (the hook's own): else read here, once for the check. */
	syncOutputs?: SyncOutputs
	/** The declaration the caller already read for its run: else read here, once for the check. */
	declaration?: PackageDeclaration
}): Promise<TddCheck> {
	const { root, packageJson } = params
	const head = params.measureLot || params.ref !== undefined ? undefined : readHeadOrNone(root)
	const resolved =
		head !== undefined
			? { commit: head }
			: (params.base ?? resolveTddBase({ root, packageJson, ref: params.ref }))
	// HEAD under `--fast` only measures the change: it is never the base the declaration is read at
	const base = params.base ?? (head === undefined && 'kind' in resolved ? resolved : undefined)
	let read: PackageDeclarationRead | undefined
	function readDeclaration(): PackageDeclarationRead {
		read ??= params.declaration
			? { declaration: params.declaration }
			: readPackageDeclaration({ root, ref: params.ref, base })
		return read
	}
	if ('failure' in resolved) {
		const declared = readDeclaration()
		return {
			status: 'failed',
			reason: 'unread' in declared ? declared.unread.text : resolved.failure,
		}
	}
	/** The declaration, read at the first judge that asks for it; unread, it ends the check. */
	function declaration(): PackageDeclaration {
		const declared = readDeclaration()
		if ('unread' in declared) throw new Error(declared.unread.text)
		return declared.declaration
	}
	let judged: TddCheck
	try {
		judged = await judgeTddReceipts({
			root,
			packageJson,
			base: resolved.commit,
			syncOutputs: params.syncOutputs ?? readSyncOutputs(root),
			declaration,
		})
	} catch (error) {
		// an unread declaration is named first: what stopped the judge before asking for it is most often its cause
		const declared = readDeclaration()
		if ('unread' in declared) return { status: 'failed', reason: declared.unread.text }
		throw error
	}
	const note = read && 'note' in read ? read.note : undefined
	const check =
		note === undefined ? judged : { ...judged, details: [note, ...(judged.details ?? [])] }
	const named = withUnnamedReceipts({ root, check })
	if (!params.measureLot || !('source' in resolved)) return named
	return { ...named, baseNote: baseNoteOf({ root, base: resolved }) }
}

/** `check` with the line for the receipts that name no package under it, whatever it answers. */
function withUnnamedReceipts(params: { root: string; check: TddCheck }): TddCheck {
	const { root, check } = params
	const ledger = readLedger(root)
	// an unreadable ledger is the judgement's to say
	const unnamed =
		'failure' in ledger
			? []
			: unnamedReceiptsLines({ root, ledger, retired: readRetiredRedsOf({ root }) })
	if (unnamed.length === 0) return check
	return { ...check, details: [...(check.details ?? []), ...unnamed] }
}

/** The line the lot-measuring step shows beside its base: `tdd base: <short> (<source>)`. */
function baseNoteOf(params: { root: string; base: TddBase }): string {
	const { base } = params
	const short = shortCommitOf({ root: params.root, commit: base.commit })
	return TDD_BASE_LINE.replace('{commit}', () => short).replace('{source}', () => base.source)
}

/** The ledger with only the entries that name the package at `root`: no other entry ever asks for the step. */
function ownLedgerOf(params: {
	root: string
	ledger: TddLedger | { failure: string }
}): TddLedger | { failure: string } {
	const { root, ledger } = params
	if ('failure' in ledger || ledger.entries.length === 0) return ledger
	const own = readPackagePrefix({ root })
	return { ...ledger, entries: ledger.entries.filter((entry) => entry.package === own) }
}

/** The package may owe a red its change no longer shows: its ledger holds one, or cannot be read. */
function mayOweRed(ledger: TddLedger | { failure: string }): boolean {
	return 'failure' in ledger || ledgerRedFilesOf(ledger).length > 0
}

/** The step's judgement of the change since `base`. */
async function judgeTddReceipts(params: {
	root: string
	packageJson: PackageJson
	base: string
	/** The check's sync outputs: never production. */
	syncOutputs: SyncOutputs
	/** Asked only where a file, or a ledger red, is judged: a change with neither reads no declaration. */
	declaration: () => PackageDeclaration
}): Promise<TddCheck> {
	const { root, packageJson, base, syncOutputs, declaration } = params
	const exemption = readTddExemption(root)
	if (exemption.kind === 'invalid') return { status: 'failed', reason: exemption.reason }
	if (exemption.kind === 'exempt') {
		const changed = countChangedFiles({ root, base, declaration, syncOutputs })
		return {
			status: 'passed',
			cases: [],
			note: `exempt: ${exemption.reason} (${changed.production} production file(s), ${changed.test} test file(s) changed)`,
		}
	}
	// the one presence map of the run: every reader below takes test code from it
	const presence = changedTestCodeOf({ root, base })
	if ('unread' in presence) return { status: 'failed', reason: presence.unread.text }
	const isAsked =
		testsWithVitest(packageJson) || changesTestsOfOtherRunner({ root, base, presence, declaration })
	const recorded = readLedger(root)
	const ledger = isAsked ? recorded : ownLedgerOf({ root, ledger: recorded })
	if (!isAsked && !mayOweRed(ledger))
		return { status: 'skipped', reason: 'the package does not test with vitest' }
	if ('failure' in ledger) return { status: 'failed', reason: ledger.failure }
	// the lists read for their shape here; their entries are checked against the lot store with the cases (readTddState)
	for (const list of ['accept', 'revised'] as const) {
		const entries = readDeclaredCases({ path: join(root, LOT_FILE), list })
		if ('failure' in entries) return { status: 'failed', reason: entries.failure }
	}
	const gone = readGoneEntries(root)
	if ('failure' in gone) return { status: 'failed', reason: gone.failure }
	const moves = readMovedEntries(root)
	if ('failure' in moves) return { status: 'failed', reason: moves.failure }
	const testCode =
		presence.paths.size === 0
			? new Map<string, string>()
			: hashChangedTestCode({ root, base, presence, declaration: declaration() })
	// a change that only deletes test files still lists their cases, as deleted; one that only moves them with their
	// bytes lists theirs, as the base's (the hook proves them at the production committed)
	// a red whose file left the change is read by the state, so no early pass while the ledger holds a red
	if (
		testCode.size === 0 &&
		ledgerRedFilesOf(ledger).length === 0 &&
		listDeletedTestFiles({ root, base, presence }).length === 0 &&
		listMovedTestFiles({ root, base, presence }).length === 0
	)
		return { status: 'passed', cases: [], note: 'no test code new or changed since the base' }
	const asked = {
		root,
		packageJson,
		ledger,
		base,
		presence,
		syncOutputs,
		declaration: declaration(),
	}
	const read = await readTddStateWithProofs(asked)
	if ('failure' in read)
		return {
			status: 'failed',
			reason: read.failure,
			...(read.tail && { lines: [...read.tail] }),
		}
	const { state, proofs } = read
	const { acceptances, revisions } = state
	const counted = {
		acceptances: verifiedEntriesOf(acceptances),
		revisions: verifiedEntriesOf(revisions),
	}
	const cases = state.cases.map((line): JudgedCase => ({
		label: caseLabel(line),
		status: line.status,
		file: line.file,
		name: line.name,
		project: line.project,
		testFileHash: line.testFileHash,
		...(line.movedFile && { movedFile: line.movedFile }),
		...(line.skippedAsWritten && { skippedAsWritten: line.skippedAsWritten }),
		...(line.revision && { revision: line.revision }),
		// the hand-over card asks the gate's own reader which entries a red on the base used
		...(line.flags.includes(RED_ON_BASE_FLAG) && {
			flags: line.flags,
			dependencies: line.dependencies,
		}),
	}))
	const listed = { cases, proofs }
	// the grouped moved lines, kept in the gate record for the hand-over card
	const moved = state.moves ? movedLines(state.moves).grouped : []
	const open = state.cases.filter(
		(line) =>
			line.status !== 'green' &&
			line.status !== 'unchanged' &&
			line.status !== 'accepted' &&
			line.status !== 'revised',
	)
	const retired = readRetiredRedsOf({ root })
	const judging = withoutRetired({ ledger, retired })
	const restingOnRollback = open.filter((line) =>
		restsOnRollback({ receipts: receiptsOf({ ledger: judging, testCase: line }) }),
	)
	const revisedHelpers = listRevisedHelpers({ ledger, testCode, revisions: counted.revisions })
	const evidence = [
		...revisedHelpers.map(({ file, entry }) => `revised  ${file}  ${entry.reason}`),
		...state.cases
			.filter((line) => line.status === 'revised')
			.map(
				(line) =>
					`revised  ${caseLabel(line)}  ${findCaseEntry({ entries: counted.revisions, testCase: line, list: 'revised' })?.reason ?? '(no longer in the lot file)'}${line.revision?.words === undefined ? '' : `  ${line.revision.words}`}`,
			),
		...state.cases
			.filter((line) => line.status === 'accepted')
			.map(function acceptedLine(line) {
				const entry = findCaseEntry({
					entries: counted.acceptances,
					testCase: line,
					list: 'accept',
				})
				const flag = personFlagOf(entry)
				return `accepted  ${caseLabel(line)}  ${entry?.reason ?? '(no longer in the lot file)'}${flag === undefined ? '' : `  ${flag}`}`
			}),
		...state.findings.map(findingLine),
		...movesLines(state.moves),
		...supersededLinesOf(state.movedUses),
		...state.cases.flatMap((line) => skippedReceiptsLine(line) ?? []),
		...state.cases
			.filter((line) => line.flags.length)
			.map((line) => `flag  ${caseLabel(line)}  ${line.flags.join(', ')}`),
	]
	const labels = state.cases.map((line) => caseLabel(line))
	const movePairs = pairedMovesOf({ root, base, presence })
	const files = [...new Set(state.cases.map((line) => line.file))]
	const revisedCases = state.cases.filter((line) => line.status === 'revised')
	evidence.push(
		...acceptances
			.filter(
				(acceptance) =>
					!state.cases.some((line) =>
						entryNamesCase({ entry: acceptance.case, testCase: line, list: 'accept' }),
					),
			)
			.map((acceptance) =>
				unusedEntryLine({
					head: 'unused accept',
					list: 'accept',
					// a carried entry is not in the lot file: the entry it came from is, the one `--remove` drops
					entry: acceptance.carriedFrom ?? acceptance.case,
					why: 'no case of the change has that name',
					reason: acceptance.reason,
					candidates: labels,
					known: state.cases,
				}),
			),
		...revisions
			.filter(
				(revision) =>
					!revisedCases.some((line) =>
						entryNamesCase({ entry: revision.case, testCase: line, list: 'revised' }),
					) &&
					!namesRevisedHelper({ entry: revision, helpers: revisedHelpers }) &&
					!namesRedOnBaseCase({ entry: revision, lines: state.cases }),
			)
			.map((revision) =>
				unusedEntryLine({
					head: 'unused revised entry',
					list: 'revised',
					entry: revision.case,
					why: 'no case of the change stands revised by a red run',
					reason: revision.reason,
					candidates: isCaseForm(revision.case) ? labels : files,
					known: state.cases,
				}),
			),
		...gone
			.filter(
				(entry) =>
					!state.findings.some(
						(finding) =>
							finding.verb === 'gone' && entryNamesFile({ entry: entry.file, file: finding.file }),
					),
			)
			.map((entry) =>
				unusedEntryLine({
					head: 'unused gone entry',
					list: 'gone',
					entry: entry.file,
					why: 'no test call of the base gone without a title in a file it names',
					reason: entry.reason,
					candidates: files,
				}),
			),
		...state.movedUses
			// only an entry whose source holds no red is unused: the red of an in-use entry carries its own refusal
			.filter((line) => line.use === 'unused')
			.map(({ entry }) => entry)
			.map((entry) =>
				isPairedMove({ entry, pairs: movePairs })
					? fillMessage({
							template: MOVED_ENTRY_NOT_NEEDED,
							values: {
								from: entry.from,
								to: entry.to,
								remove: fillMessage({
									template: UNUSED_ENTRY_REMOVE,
									values: {
										list: 'moved',
										entry: [entry.from, entry.to].map((word) => shellWord(word)).join(' '),
									},
								}),
							},
						})
					: unusedEntryLine({
							head: 'unused moved entry',
							list: 'moved',
							entry: entry.to,
							removeWords: [entry.from, entry.to],
							why: `no case of the change carries a red from ${entry.from}`,
							reason: entry.reason,
							candidates: isCaseForm(entry.to) ? labels : files,
						}),
			),
	)
	const zeroCases = state.zeroCases ?? []
	// a file that ran no case fails the step as a file whose cases cannot be listed; a non-vitest file only shows
	const unlisted = [
		...state.unlisted.map(
			(file) =>
				`cannot list  ${file.file}  ${file.failure.kind}: ${shortMessage(file.failure.message).split('\n')[0]}`,
		),
		...zeroCaseLines({ refused: zeroCases, notVitest: [], pytestIgnored: [] }),
	]
	// the reds tdd green refuses: the same lines, never silent (GB-3)
	const orphaned = state.unaccounted.map(unaccountedLine)
	evidence.push(
		...zeroCaseLines({
			refused: [],
			notVitest: state.notVitest ?? [],
			pytestIgnored: state.pytestIgnored ?? [],
		}),
	)
	const caseLines = open.map(
		(line) =>
			`${line.status}  ${caseLabel(line)}${(line.notes ?? []).map((note) => `  ${note}`).join('')}`,
	)
	evidence.push(
		...provenElsewhereLines({
			root,
			cases: open.filter(({ status }) => status === 'missing receipt'),
			retired,
		}),
	)
	// a shared id names no single case: whatever else is wrong, the step says it first
	if (state.duplicates.length) {
		const files = [...new Set(state.duplicates.map((duplicate) => duplicate.file))]
		return {
			status: 'failed',
			...listed,
			duplicates: state.duplicates,
			reason: DUPLICATE_GATE_REASON.replace('{count}', () => String(files.length)).replace(
				'{files}',
				() => files.join(', '),
			),
			lines: [
				...state.duplicates.map(
					(duplicate) =>
						`${DUPLICATE_LABEL}  ${caseLabel(duplicate)}  ${DUPLICATE_LINES_DETAIL.replace('{lines}', () => writtenLinesOf(duplicate))}`,
				),
				...caseLines,
				...unlisted,
				...orphaned,
				...evidence,
				TDD_NEXT_STEPS,
			],
		}
	}
	const missing = open.length || unlisted.length || orphaned.length
	const missingReason = `${open.length} of ${state.cases.length} case(s) of the change without a red receipt then a green one${state.unlisted.length ? `; ${state.unlisted.length} test file(s) whose cases cannot be listed` : ''}${orphaned.length ? `; ${fillMessage({ template: ORPHANED_REDS_REASON, values: { count: String(orphaned.length) } })}` : ''}${zeroCases.length ? `; ${zeroCases.length} test file(s) that ran no case` : ''}${restingOnRollback.length ? `; ${restingOnRollback.length} of ${state.cases.length} rest on a rollback (receipts not counted)` : ''}`
	const unfrozenReason = `test code changed outside tdd red: ${state.unfrozen.join(', ')}`
	// a test file a red left open: its block after the case lines, never "changed outside tdd red"; the gate names no lot
	if (state.openFiles.length) {
		return {
			status: 'failed',
			...listed,
			reason: [
				...(missing ? [missingReason] : []),
				fillMessage({
					template: FILE_OPEN_REASON,
					values: {
						count: String(state.openFiles.length),
						files: state.openFiles.map(({ file }) => file).join(', '),
					},
				}),
				...(state.unfrozen.length ? [unfrozenReason] : []),
			].join('; '),
			lines: [
				...caseLines,
				...unlisted,
				...orphaned,
				...evidence,
				...state.openFiles.flatMap((openFile) =>
					openFileLinesOf({ open: openFile, lot: undefined }),
				),
				...receiptNotWrittenLinesOf({
					open,
					files: [...state.openFiles.map(({ file }) => file), ...state.unfrozen],
				}),
				...acceptedOnlyHelperLinesOf({ cases: state.cases, unfrozen: state.unfrozen }),
				TDD_NEXT_STEPS,
			],
		}
	}
	if (state.unfrozen.length)
		return {
			status: 'failed',
			...listed,
			reason: unfrozenReason,
			lines: [
				...caseLines,
				...unlisted,
				...orphaned,
				...evidence,
				...receiptNotWrittenLinesOf({ open, files: state.unfrozen }),
				...acceptedOnlyHelperLinesOf({ cases: state.cases, unfrozen: state.unfrozen }),
				TDD_NEXT_STEPS,
			],
		}
	if (missing)
		return {
			status: 'failed',
			...listed,
			reason: missingReason,
			lines: [...caseLines, ...unlisted, ...orphaned, ...evidence, TDD_NEXT_STEPS],
		}
	const counts = [
		countStatus({ state, status: 'green' })
			? `${countStatus({ state, status: 'green' })} red then green`
			: '',
		countStatus({ state, status: 'unchanged' })
			? `${countStatus({ state, status: 'unchanged' })} unchanged`
			: '',
		countStatus({ state, status: 'accepted' })
			? `${countStatus({ state, status: 'accepted' })} accepted`
			: '',
		countStatus({ state, status: 'revised' })
			? `${countStatus({ state, status: 'revised' })} revised`
			: '',
	].filter(Boolean)
	return {
		status: 'passed',
		...listed,
		note: state.cases.length
			? `${state.cases.length} case(s) of the change: ${counts.join(', ')}`
			: 'no test case of the change',
		...(evidence.length && { details: evidence }),
		...(moved.length && { moved }),
	}
}

/** The test file moves tdd pairs itself, new path → old path: the renames git pairs and the files moved with their bytes. */
function pairedMovesOf(params: {
	root: string
	base: string
	presence: TestCodePresence
}): Map<string, string> {
	return new Map([...listMovedTestFilePairs(params), ...listRenamedTestFilePairs(params)])
}

/** A file-level `moved` entry naming a pair tdd matches itself (`pairedMovesOf`). */
function isPairedMove(params: {
	entry: { from: string; to: string }
	pairs: ReadonlyMap<string, string>
}): boolean {
	const { entry } = params
	return (
		!isCaseForm(entry.from) && !isCaseForm(entry.to) && params.pairs.get(entry.to) === entry.from
	)
}

function countStatus(params: { state: TddState; status: string }): number {
	return params.state.cases.filter((line) => line.status === params.status).length
}

function testsWithVitest(packageJson: PackageJson): boolean {
	return Boolean(
		packageJson.devDependencies?.[VITEST_PACKAGE] ?? packageJson.dependencies?.[VITEST_PACKAGE],
	)
}

/**
 * The change touches test code of a runner other than vitest (`node:test`, pytest): a changed test file of that
 * runner; a deleted one (its runner read from its base text); or other test code (a helper, a fixture, a conftest)
 * changed or deleted in a package that holds a test file of that runner.
 */
function changesTestsOfOtherRunner(params: {
	root: string
	base: string
	presence: TestCodePresence
	declaration: () => PackageDeclaration
}): boolean {
	const { root, base, presence, declaration } = params
	const configs = readVitestConfigs({ root })
	if (
		listChangedTestFiles({ root, base, presence }).some((changed) =>
			isOtherRunnerFile({ root, file: changed.file, text: changed.text, configs }),
		)
	)
		return true
	if (
		listDeletedTestFiles({ root, base, presence }).some((file) =>
			isOtherRunnerFile({ root, file, text: readAtBase({ root, base, file }) ?? '', configs }),
		)
	)
		return true
	const touchesOtherTestCode = [
		...listChangedSince({ root, base, presence }),
		...listDeletedSince({ root, base, presence }),
	].some(
		(file) =>
			!isTestFile({ root, file }) && isPackageTestCode({ root, file, declaration: declaration() }),
	)
	return touchesOtherTestCode && holdsOtherRunnerFile({ root, configs })
}

/** The package holds a test file of a runner other than vitest. */
function holdsOtherRunnerFile(params: { root: string; configs: VitestConfigs }): boolean {
	const { root, configs } = params
	return listRepositoryFiles({ root, folder: '.' }).some(function isOtherRunnerTestFile(file) {
		const path = join(root, file)
		if (!isTestFile({ root, file }) || !existsSync(path)) return false
		return isOtherRunnerFile({ root, file, text: readFileSync(path, 'utf8'), configs })
	})
}

/** The test file runs under a known runner other than vitest. */
function isOtherRunnerFile(params: {
	root: string
	file: string
	text: string
	configs: VitestConfigs
}): boolean {
	const runner = runnerOf(params)
	return runner !== undefined && runner !== 'vitest'
}

/**
 * The line of a lot file entry that matches nothing: what it names and why it is unused, the closest real label of the
 * change (`candidates`: its case labels, or its test files), its reason, and the verb that drops it.
 */
function unusedEntryLine(params: {
	head: string
	list: string
	entry: string
	why: string
	/** The entry's reason; a `moved` entry has none. */
	reason?: string
	candidates: readonly string[]
	/** The change's cases: an entry in case form names its nearest whole id among them (`nearestCaseIds`). */
	known?: readonly TestCaseId[]
	/** What `--remove` takes to drop the entry: the entry itself, or a move's from and to. */
	removeWords?: readonly string[]
}): string {
	const [closest] =
		params.known !== undefined && isCaseForm(params.entry)
			? nearestCaseIds({ written: params.entry, known: params.known })
			: closestNames({
					name: params.entry,
					candidates: params.candidates,
					limit: UNUSED_ENTRY_CLOSEST_LIMIT,
				})
	const named = closest === undefined ? '' : UNUSED_ENTRY_CLOSEST.replace('{label}', () => closest)
	const remove = UNUSED_ENTRY_REMOVE.replace('{list}', params.list).replace('{entry}', () =>
		(params.removeWords ?? [params.entry]).map((word) => shellWord(word)).join(' '),
	)
	const reason = params.reason === undefined ? '' : ` (${params.reason})`
	return `${params.head}  ${params.entry}  ${params.why}${named}${reason}${remove}`
}

/**
 * The route of each open or unfrozen file whose open cases include one accepted with no `accepted` receipt written: the
 * note the case line shows (`acceptStandingNoteOf`), said once for the file, before the tail.
 */
function receiptNotWrittenLinesOf(params: {
	open: readonly CaseStatusLine[]
	files: readonly string[]
}): string[] {
	return params.files.flatMap(function noteOf(file): string[] {
		const note = acceptStandingNoteOf({
			standing: 'receipt-not-written',
			testCase: { file, name: '', project: '' },
			lot: undefined,
		})
		const named = params.open.some(
			(line) => line.file === file && (line.notes ?? []).includes(note ?? ''),
		)
		return named && note !== undefined ? [note] : []
	})
}
