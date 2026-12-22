/**
 * The green books: which red-receipted cases of a green run got no verdict in their project. Pure: it reads the
 * ledger, the run's cases and labels, and answers the cases to refuse.
 */
import { frozenHashOf } from './case-status.ts'
import { countingReceipts } from './counting-receipts.ts'
import { GREEN_BALANCE_DETAILS } from './green-books.constants.ts'
import { findMovedFroms } from './lot-declaration.ts'
import { caseLabel, isTargeted } from './select-cases.ts'
import { PROOF_KINDS, REFUSED_LABEL } from './tdd.constants.ts'

import type {
	GreenBalanceReason,
	GreenBooksFile,
	UnaccountedRed,
	UnaccountedRedsParams,
} from './green-books.types.ts'
import type { TddLedger, TestCaseId } from './tdd.types.ts'

/**
 * The red-receipted cases of the run that the run gave no verdict in their project, each with its reason: the files in
 * the run's order, within a file the cases in the order of their first receipt.
 */
export function unaccountedRedsOf(params: UnaccountedRedsParams): UnaccountedRed[] {
	const { ledger, cases, accounted } = params
	// the cases a `moved` entry names the run's cases as the new label of: their red is carried, not owed again
	const movedFrom = new Set(
		cases.flatMap((testCase) =>
			findMovedFroms({ entries: params.moves, testCase }).map(({ from }) => caseLabel(from)),
		),
	)
	return params.files.flatMap(function unaccountedOfFile(file) {
		return caseIdsOf({ ledger, file: file.file })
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
					cases,
					ledger,
					proofTestFileHash: proof?.testFileHash,
					running: params.projectsRunning(testCase.file),
				})
				return [{ testCase, reason }]
			})
	})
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
 * The test file is as its red froze it: the frozen hash equals the file's hash now, or, never frozen, the proof's
 * `testFileHash` does.
 */
export function isFileAsFrozen(params: {
	ledger: TddLedger
	file: string
	testFileHash: string | undefined
	proofTestFileHash: string | undefined
}): boolean {
	const frozen = frozenHashOf({ ledger: params.ledger, file: params.file })
	return (
		frozen === params.testFileHash ||
		(frozen === undefined && params.proofTestFileHash === params.testFileHash)
	)
}

/**
 * The distinct cases the ledger's receipts of the file name, in the order of their first receipt. It reads the ledger,
 * not the run's cases, so `findDuplicateCaseIds` (a duplicate check over run cases) does not apply.
 */
function caseIdsOf(params: { ledger: TddLedger; file: string }): TestCaseId[] {
	const ids = new Map<string, TestCaseId>()
	for (const entry of params.ledger.entries) {
		if (entry.kind === 'freeze' || entry.file !== params.file) continue
		const id = { file: entry.file, name: entry.name, project: entry.project }
		if (!ids.has(caseLabel(id))) ids.set(caseLabel(id), id)
	}
	return [...ids.values()]
}

/** Why the case has no verdict, the first shape that fits. */
function reasonOf(params: {
	testCase: TestCaseId
	file: GreenBooksFile
	cases: UnaccountedRedsParams['cases']
	ledger: TddLedger
	proofTestFileHash: string | undefined
	running: readonly string[] | undefined
}): GreenBalanceReason {
	const { testCase, file, running } = params
	if (
		!file.movedFile &&
		!isFileAsFrozen({
			ledger: params.ledger,
			file: file.file,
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
