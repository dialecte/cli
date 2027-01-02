/**
 * What a `tdd green` records when its run fails as a whole: a refusal of each closed case of the files it ran, so the
 * earlier pass is no longer the case's last run.
 */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { caseLabel } from './case-id.ts'
import { isRollbackReceipt } from './counting-receipts.ts'
import {
	FAILED_GREEN_RUN_LINE,
	FAILED_GREEN_RUN_REASON,
	STOPPED_GREEN_RUN_LINE,
	STOPPED_GREEN_RUN_REASON,
} from './failed-green-run.constants.ts'
import { modulesOf } from './select-cases.ts'
import { hashTestCodeText } from './tdd-files.ts'
import { PASS_KINDS } from './tdd.constants.ts'

import type {
	ReportedCase,
	RunCase,
	RunnerEnd,
	TddLedger,
	TddReceipt,
	TestCaseId,
} from './tdd.types.ts'

/**
 * The refusals of a failed green run, and the line that counts them (none without a refusal). A case the run's report
 * shows as skipped keeps what it had; after a signal, only a case a report shows failed is refused.
 *
 * @intent refuse the closed cases of a green run that failed as a whole
 * @internal
 */
export function refusedByFailedRun(params: {
	root: string
	ledger: TddLedger
	/** How each process the run started ended, with the files it was given and what it reported. */
	ends: readonly RunnerEnd[]
	/** The text each test file had when the run was given it. */
	texts: ReadonlyMap<string, string>
	/** The reported cases of the files moved with their bytes: closed though no receipt may stand at those bytes. */
	movedCases: readonly RunCase[]
	productionHash: string
	at: string
}): { entries: TddReceipt[]; line?: string } {
	const stopped = params.ends.some(({ end }) => end === 'signal')
	const ranFiles = new Set(params.ends.flatMap(({ files }) => files))
	const reportedOf = reportedCasesReader({
		root: params.root,
		modules: params.ends.flatMap(({ modules }) => modules),
	})
	function testFileHashOf(file: string): string {
		return hashTestCodeText({ file, text: params.texts.get(file) ?? '' })
	}
	const { ledger, movedCases } = params
	const entries = closedCasesOf({ ledger, movedCases, testFileHashOf })
		.filter(function isRefused({ file, name, project }) {
			if (!ranFiles.has(file)) return false
			const shown = reportedOf(file).filter(
				(reported) => reported.name === name && reported.project === project,
			)
			if (stopped) return shown.some(({ state }) => state === 'failed')
			const isShownSkipped =
				shown.length > 0 &&
				shown.every(({ state, skipShown }) => state === 'skipped' && skipShown === true)
			return !isShownSkipped
		})
		.map(({ file, name, project, caseHash }) => ({
			kind: 'refused' as const,
			file,
			name,
			project,
			caseHash,
			testFileHash: testFileHashOf(file),
			productionHash: params.productionHash,
			reason: stopped ? STOPPED_GREEN_RUN_REASON : FAILED_GREEN_RUN_REASON,
			at: params.at,
		}))
	if (entries.length === 0) return { entries }
	const template = stopped ? STOPPED_GREEN_RUN_LINE : FAILED_GREEN_RUN_LINE
	return { entries, line: fillMessage({ template, values: { count: String(entries.length) } }) }
}

/**
 * The cases whose last red or pass receipt is a pass, rollback receipts left out. A reported case of a moved file whose
 * last such receipt is not at the file's bytes now is closed too, as the gate reads it `unchanged`: it is taken from the
 * report, once. Each by its id and the hash of its own code. Read from the ledger alone: a failed run may give no collect
 * to check declarations with.
 */
function closedCasesOf(params: {
	ledger: TddLedger
	movedCases: readonly RunCase[]
	testFileHashOf: (file: string) => string
}): (TestCaseId & { caseHash: string })[] {
	const last = new Map<string, TddReceipt>()
	for (const entry of params.ledger.entries) {
		if (entry.kind === 'freeze' || isRollbackReceipt(entry)) continue
		if (entry.kind === 'red' || PASS_KINDS.includes(entry.kind)) last.set(caseLabel(entry), entry)
	}
	const unproven = new Map(
		params.movedCases
			.filter(
				(testCase) =>
					last.get(caseLabel(testCase))?.testFileHash !== params.testFileHashOf(testCase.file),
			)
			.map((testCase) => [caseLabel(testCase), testCase]),
	)
	for (const label of unproven.keys()) last.delete(label)
	return [...[...last.values()].filter(({ kind }) => kind !== 'red'), ...unproven.values()]
}

/** The reported cases of a file, every project's, each file's modules read once. */
function reportedCasesReader(params: {
	root: string
	modules: RunnerEnd['modules']
}): (file: string) => ReportedCase[] {
	const read = new Map<string, ReportedCase[]>()
	return function reportedCasesOf(file) {
		const known = read.get(file)
		if (known) return known
		const cases = modulesOf({ ...params, file }).flatMap((testModule) => testModule.cases)
		read.set(file, cases)
		return cases
	}
}
