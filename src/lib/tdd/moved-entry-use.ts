/**
 * Is a `moved` entry in use: the one predicate behind the gate's `unused moved entry` note, green's books and the
 * state `lot status` prints, so no reader calls an entry unused while another refuses the red it was recorded for.
 */
import { caseLabel, isCaseForm, ledgerCasesOf } from './case-id.ts'
import { countingReceipts } from './counting-receipts.ts'
import { findMovedFroms } from './lot-declaration.ts'
import { SUPERSEDED_ENTRY_LINE } from './moved-entry-use.constants.ts'
import { CASE_ARGUMENT_SEPARATOR, PROJECT_SUFFIX_PATTERN } from './tdd.constants.ts'

import type {
	MovedEntryUse,
	MovedEntryUseLine,
	MovedEntryUseParams,
	MovedUseCase,
} from './moved-entry-use.types.ts'
import type { TddLedger, TestCaseId } from './tdd.types.ts'

/**
 * `carries` first (a counting `moved`-flagged red of a listed target at its hash now, or a listed `movedFile`
 * target; a stale flag whose case changed does not carry), then `superseded` (the target holds its own counting red at
 * its hash now, no `moved` flag), then `in-use` (the source holds a red nothing carries), else `unused`.
 */
export function movedEntryUseOf(params: MovedEntryUseParams): MovedEntryUse {
	const sources = sourceCasesOf(params)
	const sourceReds = sources.flatMap((source) => countingRedsOf({ ...params, testCase: source }))
	// the target's call is matched against each source case's latest red only, as the carry (`movedCarryOf`) reads it
	const latestSourceReds = sources.flatMap((source) =>
		countingRedsOf({ ...params, testCase: source }).slice(-1),
	)
	const targets = targetCasesOf(params)
	const movedFiles = new Set(params.files.filter((file) => file.movedFile).map(({ file }) => file))
	const atHash = targets.map((target) => ({
		target,
		reds: countingRedsOf({ ...params, testCase: target }).filter(
			(red) => target.caseHash !== undefined && red.caseHash === target.caseHash,
		),
	}))
	// a flagged red at the target's hash proves a carry happened; a moved file carries only a source that holds a red
	if (atHash.some(({ reds }) => reds.some((red) => red.flags?.includes('moved')))) return 'carries'
	if (sourceReds.length === 0) return 'unused'
	// a moved file, or a target at the very call the source's red froze (the carry waits for `tdd red`)
	if (
		targets.some(
			(target) =>
				target.movedFile ||
				movedFiles.has(target.file) ||
				latestSourceReds.some((red) => red.caseHash === target.caseHash),
		)
	)
		return 'carries'
	if (atHash.some(({ reds }) => reds.length > 0)) return 'superseded'
	return 'in-use'
}

/** The `superseded` line of each entry whose source red retired through its target, in the lot file's order. */
export function supersededLinesOf(uses: readonly MovedEntryUseLine[]): string[] {
	return uses
		.filter((line) => line.use === 'superseded')
		.map(({ entry }) =>
			SUPERSEDED_ENTRY_LINE.replace('{from}', () => entry.from).replace('{to}', () => entry.to),
		)
}

/**
 * The labels of the source cases the entry retires: those of a `carries` or `superseded` entry that a listed target
 * names (a file entry speaks for the cases whose name the target file holds); none for an entry still owed.
 */
export function movedSourceLabelsOf(params: MovedEntryUseParams): string[] {
	const use = movedEntryUseOf(params)
	if (use !== 'carries' && use !== 'superseded') return []
	return targetCasesOf(params).flatMap((testCase) =>
		findMovedFroms({
			entries: [params.entry],
			testCase,
			known: ledgerCasesOf({ ledger: params.ledger }),
		}).map(({ from }) => caseLabel(from)),
	)
}

/**
 * The labels of the source cases of an `in-use` entry: their red is owed, and the refusal names the `lot moved` route
 * (the entry was recorded for them, nothing carries it); none for any other use.
 */
export function movedOwedLabelsOf(params: MovedEntryUseParams): string[] {
	if (movedEntryUseOf(params) !== 'in-use') return []
	return sourceCasesOf(params).map((source) => caseLabel(source))
}

/** The listed cases the entry names as its target. */
function targetCasesOf(params: MovedEntryUseParams): MovedUseCase[] {
	return params.cases.filter(
		(testCase) =>
			findMovedFroms({
				entries: [params.entry],
				testCase,
				known: ledgerCasesOf({ ledger: params.ledger }),
			}).length > 0 &&
			// a file entry speaks only where its earlier file holds the case's name
			(isCaseForm(params.entry.to) ||
				sourceCasesOf(params).some((source) => source.name === testCase.name)),
	)
}

/** The ledger's cases on the entry's `from` side: its one case, or every case of its file. */
function sourceCasesOf(params: Pick<MovedEntryUseParams, 'entry' | 'ledger'>): TestCaseId[] {
	const { entry } = params
	const [file, ...rest] = entry.from.split(CASE_ARGUMENT_SEPARATOR)
	const written = rest.join(CASE_ARGUMENT_SEPARATOR)
	const project = PROJECT_SUFFIX_PATTERN.exec(written)?.[1]
	const name = project === undefined ? written : written.slice(0, -` [${project}]`.length)
	return ledgerCasesOf({ ledger: params.ledger }).filter(
		(testCase) =>
			testCase.file === file &&
			(!isCaseForm(entry.to) ||
				(testCase.name === name && (project === undefined || testCase.project === project))),
	)
}

/** The receipts of the case the read rule counts that are reds. */
function countingRedsOf(params: MovedEntryUseParams & { testCase: TestCaseId }) {
	return countingReceipts({
		ledger: params.ledger,
		testCase: params.testCase,
		acceptances: params.acceptances,
		revisions: params.revisions,
		retired: params.retired,
	}).counting.filter((receipt) => receipt.kind === 'red')
}
