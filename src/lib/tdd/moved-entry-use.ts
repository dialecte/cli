/**
 * Is a `moved` entry in use: the one predicate behind the gate's `unused moved entry` note, green's books and the
 * state `lot status` prints, so no reader calls an entry unused while another refuses the red it was recorded for.
 */
import { caseLabel, isCaseForm, namesCase } from './case-id.ts'
import { countingReceipts, isProvenRedThenGreen } from './counting-receipts.ts'
import { findMovedFroms, isRevisedCase } from './lot-declaration.ts'
import {
	chainKnownOf,
	chainReadingOf,
	chainStartsOf,
	finalTargetsOf,
	movedChainOf,
	sameChainCase,
} from './moved-chain.ts'
import { SUPERSEDED_ENTRY_LINE } from './moved-entry-use.constants.ts'
import { caseHashOfBody } from './select-cases.ts'
import { PROOF_KINDS } from './tdd.constants.ts'

import type {
	AskedTargetsOfParams,
	EntryReading,
	IsRedPassedToParams,
	MovedEntryRead,
	MovedEntryReadsParams,
	MovedEntryUse,
	MovedEntryUseLine,
	MovedEntryUseParams,
	MovedUseCase,
	RedPair,
	RunReading,
} from './moved-entry-use.types.ts'
import type { TddReceipt, TestCaseId } from './tdd.types.ts'

/**
 * The reading of every `moved` entry of a run, in the entries' order: each entry's use computed once, the ledger's
 * cases indexed once for the run, so the books, the state and the gate share one read of one entry.
 */
// dialecte-allow duplicate-read: reads every entry over a run; movedEntryUseOf reads one with no run in hand
export function movedEntryReadsOf(params: MovedEntryReadsParams): MovedEntryRead[] {
	const run = runReadingOf(params)
	return params.moves.map((entry) => readOf({ ...run, entry }))
}

/** The use of one entry, read with no run in hand (no case is judged): the labels are not computed. */
export function movedEntryUseOf(params: MovedEntryUseParams): MovedEntryUse {
	const known = chainKnownOf({ ledger: params.ledger, cases: params.cases })
	return entryUseOf({ ...params, entries: params.entries ?? [params.entry], known }).use
}

/**
 * Whether a source's red passes to the target: the only place a move retires a source. A red leaves the open set only
 * when its own case, or the case it was moved to, was judged at its current text. The first line that applies decides.
 */
export function isRedPassedTo(params: IsRedPassedToParams): boolean {
	const { target, counting, source, sourceRed } = params
	const atHash = counting.filter((receipt) => receipt.caseHash === target.caseHash)
	// a red of the source is answered only by a red that recorded exactly that receipt, proven green at its own call
	const answersSource = counting.some(
		(receipt) =>
			receipt.kind === 'red' &&
			receipt.movedFrom?.some(
				(answered) => answered.at === sourceRed?.at && answered.case === caseLabel(source),
			) &&
			isProvenRedThenGreen({ receipts: counting, caseHash: receipt.caseHash }),
	)
	// the target is then a red-receipted case itself, asked by name: run or not, one refusal stays
	if (
		atHash.some(
			(receipt) => receipt.kind === 'red' || (receipt.kind === 'revised' && answersSource),
		)
	)
		return true
	if (!params.judged) return false
	// a moved file's case is asked no red: green runs it on the base's proof
	if (params.movedFile) return params.sameCall
	// the target passes on that proof and nobody asks the old red
	if (atHash.some((receipt) => PROOF_KINDS.includes(receipt.kind))) return false
	// safe with no proof: green, status and the gate refuse the target until `tdd red` judges it
	return params.sameCall || params.revised
}

/** The moved targets whose own red is asked: a source of their entry holds a red and the target can take it. */
export function askedTargetsOf(params: AskedTargetsOfParams): TestCaseId[] {
	const run = runReadingOf(params)
	return params.moves.flatMap(function askedOfEntry(entry) {
		const { sources, targets } = entryUseOf({ ...run, entry })
		return redPairsOf({ ...run, entry, sources, targets })
			.filter(({ hasRed, facts }) => hasRed && (facts.sameCall || facts.revised))
			.map(({ facts }) => facts.target)
	})
}

/** What the readings of one run share, built once: the `known` cases and the chain. */
function runReadingOf(params: MovedEntryReadsParams): Omit<RunReading, 'entry'> {
	const { moves, ...rest } = params
	return {
		...rest,
		entries: params.entries ?? moves,
		known: params.known ?? chainKnownOf({ ledger: params.ledger, cases: params.cases }),
	}
}

/**
 * Each source of the entry with each target it can pass its red to (a joinable project; for a file entry the same
 * name), and the facts the retire rule reads of the two.
 */
function redPairsOf(
	params: RunReading & { sources: readonly TestCaseId[]; targets: readonly MovedUseCase[] },
): RedPair[] {
	const { entry, sources, targets, judged } = params
	const movedFiles = movedFilesOf(params.files)
	const sourceFacts = sources.map(function factsOfSource(source) {
		const counting = countingOf({ ...params, testCase: source })
		return { source, latestRed: counting.filter((receipt) => receipt.kind === 'red').at(-1) }
	})
	return targets.flatMap(function pairsOfTarget(target) {
		const counting = countingOf({ ...params, testCase: target })
		const isJudged = judged({ testCase: target })
		const revised = isRevisedCase({ revisions: params.revisions, testCase: target })
		return sourceFacts
			.filter(
				({ source }) =>
					joinsProject({ source, target }) && (isCaseForm(entry.to) || source.name === target.name),
			)
			.map(({ source, latestRed }) => ({
				source,
				hasRed: latestRed !== undefined,
				facts: {
					target,
					counting,
					source,
					sourceRed: latestRed,
					judged: isJudged,
					movedFile: target.movedFile === true || movedFiles.has(target.file),
					sameCall: latestRed !== undefined && isAtCallOf({ source, red: latestRed, target }),
					revised,
				},
			}))
	})
}

/** Two cases a move may join: the same project, or either unspecified. */
function joinsProject(params: { source: TestCaseId; target: TestCaseId }): boolean {
	const { source, target } = params
	return source.project === '' || target.project === '' || source.project === target.project
}

/** The listed files that moved with their bytes. */
function movedFilesOf(files: MovedEntryUseParams['files']): ReadonlySet<string> {
	return new Set(files.filter((file) => file.movedFile).map(({ file }) => file))
}

/** The use of an entry with the sources and final targets it was read on. */
// dialecte-allow duplicate-read: the read movedEntryUseOf wraps, which also answers the sources and targets
function entryUseOf(params: EntryReading): {
	use: MovedEntryUse
	sources: TestCaseId[]
	targets: MovedUseCase[]
} {
	const starts = isCaseForm(params.entry.to)
		? chainStartsOf({
				entries: params.entries,
				written: params.entry.from,
				known: params.known,
			})
		: sourceCasesOf(params)
	const targets = targetCasesOf({ ...params, sources: starts })
	const sources = isCaseForm(params.entry.to) ? chainSourcesOf({ ...params, starts }) : starts
	return { use: useOf({ ...params, sources, targets }), sources, targets }
}

/**
 * The entry's use, then each of its own sources retired when one of its targets passes `isRedPassedTo`, else owed. A
 * spent entry (`carries`, `superseded`) that retires nothing reads `in-use`, so no line contradicts its refusal; an
 * `unused` or `carries-accept` one owes nothing.
 */
function readOf(params: RunReading): MovedEntryRead {
	const { entry } = params
	const { use, sources, targets } = entryUseOf(params)
	if (use === 'unused' || use === 'carries-accept')
		return { entry, use, retiredLabels: [], owedLabels: [] }
	const retired = new Set(
		redPairsOf({ ...params, sources, targets })
			.filter(({ facts }) => isRedPassedTo(facts))
			.map(({ source }) => caseLabel(source)),
	)
	return {
		entry,
		use: retired.size === 0 ? 'in-use' : use,
		retiredLabels: [...retired],
		owedLabels: sources.map(caseLabel).filter((label) => !retired.has(label)),
	}
}

/** The cases a case entry's `from` names, then the sources of each through the chain, each once. */
function chainSourcesOf(params: EntryReading & { starts: readonly TestCaseId[] }): TestCaseId[] {
	const { entries, known, starts } = params
	const chained = starts.flatMap(
		(from) => movedChainOf({ entries, from, known, inChange: params.cases }).sources,
	)
	const byLabel = new Map([...starts, ...chained].map((source) => [caseLabel(source), source]))
	return [...byLabel.values()]
}

/**
 * The target holds the call a source's red froze: under the target's own name (the base's same-call read) or under
 * the source's name over the target's body (a renamed source).
 */
function isAtCallOf(params: {
	source: TestCaseId
	red: TddReceipt
	target: MovedUseCase
}): boolean {
	const { source, red, target } = params
	if (red.caseHash === target.caseHash) return true
	return (
		target.body !== undefined &&
		red.caseHash === caseHashOfBody({ name: source.name, body: target.body })
	)
}

/**
 * `carries` first (a counting `moved`-flagged red of a target at its hash now, a `movedFile` target, or a target at the
 * call a source's latest red froze), then `carries-accept`, then `superseded` (the target holds its own counting red,
 * or a counted `revised` receipt, at its hash now), then `in-use` (a source holds a red nothing carries), else
 * `unused`. Whether a source is retired is `isRedPassedTo`'s alone.
 */
function useOf(
	params: EntryReading & { sources: readonly TestCaseId[]; targets: readonly MovedUseCase[] },
): MovedEntryUse {
	const { sources, targets } = params
	// each source's counting reds, read once: the source reds and the latest of each (the carry reads the latest only)
	const redsOfSources = sources.map((source) =>
		countingOf({ ...params, testCase: source }).filter((receipt) => receipt.kind === 'red'),
	)
	const sourceReds = redsOfSources.flat()
	const latestSourceReds = redsOfSources.flatMap((reds, index) =>
		reds.slice(-1).map((red) => ({ source: sources[index], red })),
	)
	const movedFiles = movedFilesOf(params.files)
	const atHash = targets.map((target) =>
		countingOf({ ...params, testCase: target }).filter(
			(receipt) =>
				(receipt.kind === 'red' || receipt.kind === 'revised') &&
				receipt.caseHash === target.caseHash,
		),
	)
	// a flagged red at the target's hash proves a carry happened; a moved file carries only a source that holds a red
	if (atHash.some((reds) => reds.some((red) => red.flags?.includes('moved')))) return 'carries'
	if (carriesAcceptOf({ ...params, targets })) return 'carries-accept'
	// a revised target holding its own receipt spends the entry even when its source has no red to retire
	if (sourceReds.length === 0)
		return targets.some(
			(testCase, index) =>
				atHash[index].length > 0 && isRevisedCase({ revisions: params.revisions, testCase }),
		)
			? 'superseded'
			: 'unused'
	if (
		targets.some(
			(target) =>
				target.movedFile ||
				movedFiles.has(target.file) ||
				latestSourceReds.some(({ source, red }) => isAtCallOf({ source, red, target })),
		)
	)
		return 'carries'
	if (atHash.some((reds) => reds.length > 0)) return 'superseded'
	return 'in-use'
}

/**
 * A source's accept travels to a target of the entry: the entry `readAcceptances` carried to the target is verified
 * (the store backs it at the source's name over the target's call), and it comes from the entry's own source or one of
 * that source's chain (an accepted case holds no receipt, so the sources are read from the entry, not the ledger).
 */
function carriesAcceptOf(
	params: EntryReading & { sources: readonly TestCaseId[]; targets: readonly MovedUseCase[] },
): boolean {
	const { entry, known, sources, targets } = params
	if (!isCaseForm(entry.to)) return false
	return params.acceptances.some((acceptance) => {
		if (acceptance.carriedFrom === undefined || acceptance.unverified !== undefined) return false
		const carriedFrom = chainReadingOf({ written: acceptance.carriedFrom, known })
		return (
			sources.some((source) => sameChainCase({ left: source, right: carriedFrom })) &&
			targets.some((target) => namesCase({ written: acceptance.case, testCase: target }))
		)
	})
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
 * The listed cases the entry names as its target (a file entry speaks only where its earlier file holds the name): a
 * case entry's own `to`, walked forward in each project its `from` starts in, never another entry out of that `from`.
 */
function targetCasesOf(params: EntryReading & { sources: readonly TestCaseId[] }): MovedUseCase[] {
	if (isCaseForm(params.entry.to)) {
		const finals = params.sources.flatMap((start) =>
			finalTargetsOf({
				entries: params.entries,
				entry: params.entry,
				known: params.known,
				inChange: params.cases,
				project: start.project,
			}),
		)
		return params.cases.filter((testCase) =>
			finals.some((final) => sameChainCase({ left: final, right: testCase })),
		)
	}
	return params.cases.filter(
		(testCase) =>
			findMovedFroms({ entries: [params.entry], testCase, known: params.known }).length > 0 &&
			(isCaseForm(params.entry.to) ||
				params.sources.some((source) => source.name === testCase.name)),
	)
}

/** The known cases of the file a file entry moved from. */
function sourceCasesOf(params: Pick<EntryReading, 'entry' | 'known'>): TestCaseId[] {
	return params.known.filter((testCase) => testCase.file === params.entry.from)
}

/** The receipts of the case the read rule counts. */
function countingOf(params: MovedEntryUseParams & { testCase: TestCaseId }) {
	return countingReceipts({
		ledger: params.ledger,
		testCase: params.testCase,
		acceptances: params.acceptances,
		revisions: params.revisions,
		retired: params.retired,
	}).counting
}
