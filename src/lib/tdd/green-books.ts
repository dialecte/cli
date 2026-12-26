/**
 * The green books: which red-receipted cases of a green run got no verdict in their project. It reads the ledger, the
 * run's cases and labels, and answers the cases to refuse; the texts of the ledger files the run did not list are read
 * once each, to tell a file that left the change.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { caseLabel, ledgerCasesOf } from './case-id.ts'
import { frozenHashOf } from './case-status.ts'
import { countingReceipts } from './counting-receipts.ts'
import { fileFreezeOf } from './file-freeze.ts'
import { GREEN_BALANCE_DETAILS } from './green-books.constants.ts'
import { isCaseJudgedByGreen } from './judged-by-green.ts'
import { movedEntryReadsOf } from './moved-entry-use.ts'
import { isTargeted } from './select-cases.ts'
import { hashTestCodeText, readAtBase } from './tdd-files.ts'
import { PROOF_KINDS, REFUSED_LABEL } from './tdd.constants.ts'

import type {
	GreenBalanceReason,
	GreenBooksFile,
	JudgedFile,
	UnaccountedRed,
	UnaccountedRedsParams,
} from './green-books.types.ts'
import type { FileFreeze, TddLedger, TestCaseId } from './tdd.types.ts'

/**
 * The cases this green judges, as a lookup by case: the run's own rule over its cases, targets and moved files, read
 * once. A case of a moved file the run skipped is judged only where its source does not skip it, which the books
 * cannot read: it counts as not judged here (its source stays owed).
 */
function judgedOf(
	params: Pick<UnaccountedRedsParams, 'cases' | 'targets' | 'files'>,
): (params: { testCase: TestCaseId }) => boolean {
	const movedFiles = new Set(params.files.filter((file) => file.movedFile).map(({ file }) => file))
	return judgedAmong(
		params.cases.filter((testCase) =>
			isCaseJudgedByGreen({
				testCase,
				targets: params.targets,
				movedFiles,
				isSkippedAtThisRun: () => false,
			}),
		),
	)
}

/** The judged lookup over the cases a run gives a verdict. */
export function judgedAmong(
	cases: readonly TestCaseId[],
): (params: { testCase: TestCaseId }) => boolean {
	const labels = new Set(cases.map(caseLabel))
	return ({ testCase }) => labels.has(caseLabel(testCase))
}

/**
 * The red-receipted cases of the run that the run gave no verdict in their project, each with its reason: the files in
 * the run's order, within a file the cases in the order of their first receipt.
 */
export function unaccountedRedsOf(params: UnaccountedRedsParams): UnaccountedRed[] {
	const { ledger, cases, accounted } = params
	const known = ledgerCasesOf({ ledger })
	// the cases whose red a `moved` entry's target takes (`isRedPassedTo`): not owed again; the others stay owed with
	// the `lot moved` route
	const moved = movedEntryReadsOf({
		moves: params.moves,
		ledger,
		cases,
		judged: params.judged ?? judgedOf(params),
		files: params.files,
		acceptances: params.acceptances,
		revisions: params.revisions,
		retired: params.retired,
	})
	const movedFrom = new Set(moved.flatMap(({ retiredLabels }) => retiredLabels))
	// the sources no target of their entry takes: gone from their file, their red is owed through that entry
	const movedOwed = new Set(moved.flatMap(({ owedLabels }) => owedLabels))
	// the run's files, then the ledger files that left the change: no run case holds theirs, so none is accounted
	const judged: JudgedFile[] = [
		...params.files.map((file) => ({ file, left: false })),
		...(namesNothing(params.targets)
			? leftFilesOf({ ledger, root: params.root, base: params.base, runFiles: params.files })
			: []
		).map((file) => ({
			file: { file, testFileHash: '', movedFile: false },
			left: true,
		})),
	]
	return judged.flatMap(function unaccountedOfFile({ file, left }) {
		// one scan of the ledger for the file, read by each of its orphaned reds
		const freeze = fileFreezeOf({ ledger, file: file.file, hash: file.testFileHash })
		return known
			.filter((testCase) => testCase.file === file.file)
			.filter((testCase) => isTargeted({ testCase, targets: params.targets }))
			.filter(
				(testCase) => !accounted.has(caseLabel(testCase)) && !movedFrom.has(caseLabel(testCase)),
			)
			.flatMap(function unaccountedOfCase(testCase): UnaccountedRed[] {
				const counting = countingReceipts({
					ledger,
					testCase,
					acceptances: params.acceptances,
					revisions: params.revisions,
					retired: params.retired,
				}).counting
				if (!counting.some((receipt) => receipt.kind === 'red')) return []
				const proof = counting.filter((receipt) => PROOF_KINDS.includes(receipt.kind)).at(-1)
				const reason = reasonOf({
					testCase,
					file,
					left,
					cases,
					freeze,
					owedByMove: movedOwed.has(caseLabel(testCase)),
					proofTestFileHash: proof?.testFileHash,
					running: params.projectsRunning(testCase.file),
				})
				return [{ testCase, reason }]
			})
	})
}

/**
 * The test files of a run the books judge as run, the one reader `tdd green`, `tdd status`, the gate and the hook share:
 * a file no runner collects (the package's test globs no longer match it) is not run, it left the change.
 */
export function booksFilesOf(params: {
	files: readonly { file: string }[]
	/** The files the run found no vitest test file in (`judgeZeroCaseFiles`'s `notVitest`). */
	notVitest: readonly string[]
	hashOf: (file: string) => string
	movedFiles: ReadonlySet<string>
}): GreenBooksFile[] {
	return params.files
		.filter(({ file }) => !params.notVitest.includes(file))
		.map(({ file }) => ({
			file,
			testFileHash: params.hashOf(file),
			movedFile: params.movedFiles.has(file),
		}))
}

/** Whether the run names no file and no case: only then is a ledger file the run did not list judged as left. */
export function namesNothing(targets: UnaccountedRedsParams['targets']): boolean {
	return targets.files.length === 0 && targets.cases.length === 0
}

/**
 * The ledger files with a `red` receipt, in the order of their first receipt: the one read of which files a lot's reds
 * name, whatever the change lists.
 */
export function ledgerRedFilesOf(ledger: TddLedger): string[] {
	return [...new Set(ledger.entries.flatMap((entry) => (entry.kind === 'red' ? [entry.file] : [])))]
}

/**
 * The ledger's red files the run did not list that left the change: absent at the root, or present with the test-code
 * hash of the base's text while its red froze another. A file at the base's hash and at its last freeze's hash is the
 * lot's change already in the base: not left. A present file the base does not hold and the run did not list is left
 * as well. Only a run that names nothing judges left files: a named run lists only the files it names.
 */
function leftFilesOf(params: {
	ledger: TddLedger
	root: string
	base: string
	runFiles: readonly GreenBooksFile[]
}): string[] {
	const listed = new Set(params.runFiles.map(({ file }) => file))
	return ledgerRedFilesOf(params.ledger).filter(function isLeft(file) {
		if (listed.has(file)) return false
		if (!existsSync(join(params.root, file))) return true
		const baseText = readAtBase({ root: params.root, base: params.base, file })
		if (baseText === undefined) return true
		const atBase = hashTestCodeText({ file, text: baseText })
		const current = hashTestCodeText({
			file,
			text: readFileSync(join(params.root, file), 'utf8'),
		})
		// only the lot's change already in the base (G-8) is not left
		return !(current === atBase && redFrozenHashOf({ ledger: params.ledger, file }) === current)
	})
}

/** The hash the file's red froze: its last freeze, or, never frozen, the test file hash of its last red. */
function redFrozenHashOf(params: { ledger: TddLedger; file: string }): string | undefined {
	return (
		frozenHashOf(params) ??
		params.ledger.entries
			.filter((entry) => entry.kind === 'red' && entry.file === params.file)
			.map((entry) => ('testFileHash' in entry ? entry.testFileHash : undefined))
			.at(-1)
	)
}

/** The `refused` line of an orphaned red: the one text `tdd green`, `tdd status` and the gate print for it. */
export function unaccountedLine(params: UnaccountedRed): string {
	return `${REFUSED_LABEL}  ${caseLabel(params.testCase)}  ${balanceDetailOf(params.reason)}`
}

/** The detail a `refused` line carries for the reason. */
export function balanceDetailOf(reason: GreenBalanceReason): string {
	return GREEN_BALANCE_DETAILS[reason]
}

/**
 * The test file is as its red froze it (`fileFreezeOf`): frozen at its hash now, or, never recorded, the proof's
 * `testFileHash` is its hash now. A file a red left open is not.
 */
export function isFileAsFrozen(params: {
	/** The file's freeze at its hash now (`fileFreezeOf`). */
	freeze: FileFreeze
	testFileHash: string | undefined
	proofTestFileHash: string | undefined
}): boolean {
	const { kind } = params.freeze
	return kind === 'frozen' || (kind === 'never' && params.proofTestFileHash === params.testFileHash)
}

/** Why the case has no verdict, the first shape that fits. */
function reasonOf(params: {
	testCase: TestCaseId
	file: GreenBooksFile
	/** The file left the change: its text is gone from the run, so its reds are `left-change` before anything else. */
	left: boolean
	cases: UnaccountedRedsParams['cases']
	/** The freeze of the case's file at its hash now, read once for the file. */
	freeze: FileFreeze
	/** A `moved` entry was recorded for the case and nothing carries it. */
	owedByMove: boolean
	proofTestFileHash: string | undefined
	running: readonly string[] | undefined
}): GreenBalanceReason {
	const { testCase, file, running } = params
	// first: for an absent file the hash now is '' while the frozen one is defined, `file-changed` would win
	if (params.left) return 'left-change'
	// a case an entry was recorded for, gone from its file: the `lot moved` route, before the frozen-file reason
	if (
		params.owedByMove &&
		!params.cases.some((reported) => caseLabel(reported) === caseLabel(testCase))
	)
		return 'left-file'
	if (!file.movedFile && (params.freeze.kind === 'open' || params.freeze.kind === 'editedOpen'))
		return 'file-open'
	if (
		!file.movedFile &&
		!isFileAsFrozen({
			freeze: params.freeze,
			testFileHash: file.testFileHash,
			proofTestFileHash: params.proofTestFileHash,
		})
	)
		return 'file-changed'
	if (running !== undefined && !running.includes(testCase.project)) return 'project-not-run'
	const ofFileInProject = params.cases.filter(
		(reported) => reported.file === testCase.file && reported.project === testCase.project,
	)
	const holdsIt = ofFileInProject.some((reported) => reported.name === testCase.name)
	return ofFileInProject.length > 0 && !holdsIt ? 'left-file' : 'not-run'
}
