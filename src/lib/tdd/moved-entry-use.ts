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
	MovedEntryRead,
	MovedEntryUse,
	MovedEntryUseLine,
	MovedEntryUseParams,
	MovedUseCase,
} from './moved-entry-use.types.ts'
import type { LotMovedEntry, TestCaseId } from './tdd.types.ts'

/**
 * The reading of every `moved` entry of a run, in the entries' order: each entry's use computed once, the ledger's
 * cases indexed once for the run, so the books, the state and the gate share one read of one entry.
 */
export function movedEntryReadsOf(
	params: Omit<MovedEntryUseParams, 'entry'> & { moves: readonly LotMovedEntry[] },
): MovedEntryRead[] {
	const { moves, ...rest } = params
	const known = ledgerCasesOf({ ledger: params.ledger })
	return moves.map((entry) => readOf({ ...rest, entry, known }))
}

/** The use of one entry: `movedEntryReadsOf` over the entry alone. */
export function movedEntryUseOf(params: MovedEntryUseParams): MovedEntryUse {
	return movedEntryReadsOf({ ...params, moves: [params.entry] })[0].use
}

type EntryReading = MovedEntryUseParams & { known: readonly TestCaseId[] }

/**
 * `carries` first (a counting `moved`-flagged red of a listed target at its hash now, a listed `movedFile` target, or
 * a target at the very call a source's latest red froze: the carry waits for `tdd red`; a stale flag whose case
 * changed does not carry), then `superseded` (the target holds its own counting red at its hash now, no `moved`
 * flag), then `in-use` (the source holds a red nothing carries), else `unused`.
 */
function readOf(params: EntryReading): MovedEntryRead {
	const { entry } = params
	const sources = sourceCasesOf(params)
	const targets = targetCasesOf({ ...params, sources })
	const use = useOf({ ...params, sources, targets })
	const retires = use === 'carries' || use === 'superseded'
	return {
		entry,
		use,
		retiredLabels: retires
			? targets.flatMap((testCase) =>
					findMovedFroms({ entries: [entry], testCase, known: params.known }).map(({ from }) =>
						caseLabel(from),
					),
				)
			: [],
		owedLabels: use === 'in-use' ? sources.map((source) => caseLabel(source)) : [],
	}
}

function useOf(
	params: EntryReading & { sources: readonly TestCaseId[]; targets: readonly MovedUseCase[] },
): MovedEntryUse {
	const { sources, targets } = params
	// each source's counting reds, read once: the source reds and the latest of each (the carry reads the latest only)
	const redsOfSources = sources.map((source) => countingRedsOf({ ...params, testCase: source }))
	const sourceReds = redsOfSources.flat()
	const latestSourceReds = redsOfSources.flatMap((reds) => reds.slice(-1))
	const movedFiles = new Set(params.files.filter((file) => file.movedFile).map(({ file }) => file))
	const atHash = targets.map((target) =>
		countingRedsOf({ ...params, testCase: target }).filter(
			(red) => red.caseHash === target.caseHash,
		),
	)
	// a flagged red at the target's hash proves a carry happened; a moved file carries only a source that holds a red
	if (atHash.some((reds) => reds.some((red) => red.flags?.includes('moved')))) return 'carries'
	if (sourceReds.length === 0) return 'unused'
	if (
		targets.some(
			(target) =>
				target.movedFile ||
				movedFiles.has(target.file) ||
				latestSourceReds.some((red) => red.caseHash === target.caseHash),
		)
	)
		return 'carries'
	if (atHash.some((reds) => reds.length > 0)) return 'superseded'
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

/** The listed cases the entry names as its target (a file entry speaks only where its earlier file holds the name). */
function targetCasesOf(params: EntryReading & { sources: readonly TestCaseId[] }): MovedUseCase[] {
	return params.cases.filter(
		(testCase) =>
			findMovedFroms({ entries: [params.entry], testCase, known: params.known }).length > 0 &&
			(isCaseForm(params.entry.to) ||
				params.sources.some((source) => source.name === testCase.name)),
	)
}

/** The ledger's cases on the entry's `from` side: its one case, or every case of its file. */
function sourceCasesOf(params: Pick<EntryReading, 'entry' | 'known'>): TestCaseId[] {
	const { entry } = params
	const [file, ...rest] = entry.from.split(CASE_ARGUMENT_SEPARATOR)
	const written = rest.join(CASE_ARGUMENT_SEPARATOR)
	const project = PROJECT_SUFFIX_PATTERN.exec(written)?.[1]
	const name = project === undefined ? written : written.slice(0, -` [${project}]`.length)
	return params.known.filter(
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
