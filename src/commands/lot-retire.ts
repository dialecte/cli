/**
 * `lot gone|voided <case> <reason> --by <who> --lot <lot>`: a person retires the red receipts of a case, so that
 * nothing counts or carries them: `gone` of a case that left its test file, `voided` of one still in it.
 */
import { basename, join, relative } from 'node:path'

import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { resultOf } from '../lib/command-result.ts'
import { ownLotFolderOf } from '../lib/design/design-gate.ts'
import { realPathOf } from '../lib/file-system.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { packageRootOf } from '../lib/package-root.ts'
import { shellWord } from '../lib/shell-quote.ts'
import { caseFileHashOf, caseFileMovedRefusalOf } from '../lib/store/case-file-hash.ts'
import { readIdentity } from '../lib/store/identity.ts'
import { lotFailureExit } from '../lib/store/lot-exits.ts'
import { requireLot } from '../lib/store/resolve-lot.ts'
import { mainCheckoutPlaceOf, signerRefusalOf } from '../lib/store/signer-rules.ts'
import { workTreeHolding } from '../lib/store/store-folder.ts'
import {
	caseIdRefusalOf,
	caseLabel,
	caseReadingOf,
	ledgerCasesOf,
	resolveCaseId,
} from '../lib/tdd/case-id.ts'
import { receiptsOf } from '../lib/tdd/counting-receipts.ts'
import { RETIRED_STORE_KIND } from '../lib/tdd/retired-reds.constants.ts'
import { appendRetiredLine, readRetiredReds, retiredCutOf } from '../lib/tdd/retired-reds.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { readCaseHashes } from '../lib/tdd/tdd-state.ts'
import {
	RETIRE_LOT_PLACEHOLDER,
	RETIRE_NO_WORKTREE_FAILURE,
	VOID_VERB,
} from './lot-retire-parts.constants.ts'
import { RETIRE_LINES } from './lot-retire.constants.ts'
import { LOT_ACCEPT_SIGNATURE_OPTIONS } from './lot.constants.ts'

import type { CommandResult } from '../lib/command-result.types.ts'
import type { RetiredRed } from '../lib/tdd/retired-reds.types.ts'
import type { CaseIdResolution, TddLedger, TestCaseId } from '../lib/tdd/tdd.types.ts'
import type { RetireMode, RetireModeLines, RetireWords } from './lot-retire.types.ts'

/** The retirement of the case the words name, in the lot the words name. */
export async function runLotRetire(params: {
	mode: RetireMode
	cwd: string
	words: readonly string[]
	now: Date
}): Promise<CommandResult> {
	const { mode, cwd, now } = params
	const parsed = retireWordsOf(params.words)
	if (parsed === undefined || parsed.words.length !== 2 || parsed.words.some(isBlank))
		return { exitCode: 2, output: renderLotUsage() }
	const [entry, reason] = parsed.words
	if (parsed.by === undefined)
		return resultOf({ exitCode: 2, lines: [noSignatureLineOf({ mode, cwd, entry, reason })] })
	const { by } = parsed
	const required = requireLot({ argument: parsed.lot, cwd, mode: 'write' })
	if ('exitCode' in required) return required
	const lotFolder = required.lot
	const refusal = signerRefusalOf({ form: mode, verb: mode, by, cwd, lotFolder })
	if (refusal !== undefined) return resultOf({ exitCode: 2, lines: [refusal] })
	const seat = seatOf({ cwd, lotFolder })
	if (seat === undefined) return failureResultOf({ mode, failure: RETIRE_NO_WORKTREE_FAILURE })
	const ledger = readLedger(seat.root)
	if ('failure' in ledger) return failureResultOf({ mode, failure: ledger.failure })
	// the case is read among the package's cases with a red receipt: what a retirement acts on
	const reds = ledgerCasesOf({ ledger, kind: 'red' })
	const resolved = resolveCaseId({ written: entry, known: reds, projects: 'exact' })
	if (!('cases' in resolved))
		return unknownCaseResultOf({
			mode,
			ledger,
			resolution: resolved,
			known: reds,
			entry,
			lot: basename(lotFolder),
		})
	const [testCase] = resolved.cases
	// the case's file as it is before the listing: the line is appended only while it is still the one judged
	const fileBefore = caseFileHashOf({ root: seat.root, file: testCase.file })
	const listed = await readCaseHashes({ root: seat.root })
	if ('failure' in listed) return failureResultOf({ mode, failure: listed.failure })
	const moved = caseFileMovedRefusalOf({ root: seat.root, file: testCase.file, before: fileBefore })
	if (moved !== undefined) return lotFailureExit({ lines: [moved], json: false })
	const retired = readRetiredReds({ lotFolder, package: seat.packagePath })
	const refused = retireRefusalOf({
		mode,
		ledger,
		retired,
		testCase,
		stillListed: listed.hashes.has(caseLabel(testCase)),
		entry,
		lot: basename(lotFolder),
	})
	if (refused !== undefined) return resultOf({ exitCode: 2, lines: [refused] })
	return writeRetirement({
		mode,
		lotFolder,
		packagePath: seat.packagePath,
		ledger,
		testCase,
		entry,
		reason,
		by,
		now,
	})
}

/** Exit 2 for a case the ledger's reds do not resolve: the no-red line of the mode, then what the id misses. */
function unknownCaseResultOf(params: {
	mode: RetireMode
	ledger: TddLedger
	resolution: Exclude<CaseIdResolution, { cases: unknown[] }>
	known: TestCaseId[]
	entry: string
	lot: string
}): CommandResult {
	const { mode, ledger, resolution, known, entry, lot } = params
	const testCase = caseReadingOf({ written: entry, known })
	return resultOf({
		exitCode: 2,
		lines: [
			noRedLineOf({ mode, ledger, testCase, entry, lot }),
			caseIdRefusalOf({ written: entry, resolution, known }),
		],
	})
}

/** Appends the retirement line to the lot store and prints the success line; a store failure is the failure result. */
function writeRetirement(params: {
	mode: RetireMode
	lotFolder: string
	packagePath: string
	ledger: TddLedger
	testCase: TestCaseId
	entry: string
	reason: string
	by: string
	now: Date
}): CommandResult {
	const { mode, lotFolder, ledger, testCase, entry, reason, by } = params
	const receipts = receiptsOf({ ledger, testCase })
	const redAt = latestAt(receipts.filter((receipt) => receipt.kind === 'red'))
	const through = latestAt(receipts)
	try {
		appendRetiredLine({
			lotFolder,
			line: {
				kind: RETIRED_STORE_KIND,
				package: params.packagePath,
				case: caseLabel(testCase),
				redAt: redAt ?? '',
				through: through ?? '',
				reason,
				by,
				at: params.now.toISOString(),
			},
		})
	} catch (error) {
		return failureResultOf({
			mode,
			failure: error instanceof Error ? error.message : String(error),
		})
	}
	return resultOf({
		exitCode: 0,
		lines: [
			fillMessage({
				template: linesOfMode(mode).retired,
				values: { case: entry, redAt: redAt ?? '', by },
			}),
		],
	})
}

/**
 * Why the retirement is refused, first match: no red receipt, already covered, then the case's listed-ness (`gone`
 * refuses one still listed, `voided` one no longer listed); undefined when it stands. `entry` is the case as typed and
 * `lot` the lot's name, both printed in the lines.
 */
function retireRefusalOf(params: {
	mode: RetireMode
	ledger: TddLedger
	retired: readonly RetiredRed[]
	testCase: TestCaseId
	stillListed: boolean
	entry: string
	lot: string
}): string | undefined {
	const { mode, ledger, retired, testCase, entry, lot } = params
	const reds = receiptsOf({ ledger, testCase }).filter((receipt) => receipt.kind === 'red')
	if (reds.length === 0) return noRedLineOf({ mode, ledger, testCase, entry, lot })
	const redAt = latestAt(reds) ?? ''
	const cut = retiredCutOf({ retired, testCase })
	if (cut !== undefined && redAt <= cut)
		return fillMessage({ template: linesOfMode(mode).already, values: { case: entry, redAt } })
	// `voided` acts on a case that is listed, `gone` on one that is not
	if (params.stillListed === (mode === VOID_VERB)) return undefined
	const template = mode === VOID_VERB ? RETIRE_LINES.voided.notListed : RETIRE_LINES.stillListed
	return fillMessage({ template, values: { case: entry } })
}

/** The texts of the mode. */
function linesOfMode(mode: RetireMode): RetireModeLines {
	return mode === VOID_VERB ? RETIRE_LINES.voided : RETIRE_LINES
}

/** The words without `--by <who> --lot <lot>`, both or neither; undefined for one alone, a repeat or an empty value. */
function retireWordsOf(words: readonly string[]): RetireWords | undefined {
	const kept: string[] = []
	const values: Partial<Record<keyof typeof LOT_ACCEPT_SIGNATURE_OPTIONS, string>> = {}
	for (let index = 0; index < words.length; index++) {
		const key = (
			Object.keys(LOT_ACCEPT_SIGNATURE_OPTIONS) as Array<keyof typeof LOT_ACCEPT_SIGNATURE_OPTIONS>
		).find((name) => LOT_ACCEPT_SIGNATURE_OPTIONS[name] === words[index])
		if (key === undefined) {
			kept.push(words[index])
			continue
		}
		const value = words[index + 1]
		if (values[key] !== undefined || value === undefined || isBlank(value)) return undefined
		values[key] = value
		index++
	}
	if (values.by === undefined && values.lot === undefined) return { words: kept, by: undefined }
	if (values.by === undefined || values.lot === undefined) return undefined
	return { words: kept, by: values.by, lot: values.lot }
}

/** The word is empty or only blanks. */
function isBlank(word: string): boolean {
	return word.trim() === ''
}

/** The newest `at` of the receipts (ISO strings compared as text); undefined for none. */
function latestAt(receipts: readonly { at: string }[]): string | undefined {
	return receipts
		.map((receipt) => receipt.at)
		.reduce<string | undefined>(
			(latest, at) => (latest === undefined || at > latest ? at : latest),
			undefined,
		)
}

/** Exit 1 with the listing or ledger failure, nothing written. */
function failureResultOf(params: { mode: RetireMode; failure: string }): CommandResult {
	const template = linesOfMode(params.mode).listingFailure
	return resultOf({
		exitCode: 1,
		lines: [fillMessage({ template, values: { failure: params.failure } })],
	})
}

/** The line that tells a lane to hand the retirement to a person, naming the full form with its words quoted. */
function noSignatureLineOf(params: {
	mode: RetireMode
	cwd: string
	entry: string
	reason: string
}): string {
	const { cwd } = params
	const main = mainCheckoutPlaceOf({ cwd })?.main
	const lotFolder = ownLotFolderOf({ cwd })
	return fillMessage({
		template: linesOfMode(params.mode).noSignature,
		values: {
			case: shellWord(params.entry),
			reason: shellWord(params.reason),
			main: shellWord(main === undefined ? '' : realPathOf(main)),
			lot: lotFolder === undefined ? RETIRE_LOT_PLACEHOLDER : shellWord(basename(lotFolder)),
		},
	})
}

/** The line of a case with no red receipt: with the projects that hold the label when the lookup missed only for its suffix. */
function noRedLineOf(params: {
	mode: RetireMode
	ledger: TddLedger
	testCase: TestCaseId
	entry: string
	lot: string
}): string {
	const { mode, ledger, testCase, entry, lot } = params
	const lines = linesOfMode(mode)
	const projects = [
		...new Set(
			ledger.entries.flatMap((held) =>
				held.kind !== 'freeze' &&
				held.file === testCase.file &&
				held.name === testCase.name &&
				(held.project ?? '') !== '' &&
				testCase.project === ''
					? [held.project ?? '']
					: [],
			),
		),
	]
	if (projects.length === 0)
		return fillMessage({ template: lines.noRed, values: { case: entry, lot } })
	return fillMessage({
		template: lines.noRedProjects,
		values: { case: entry, lot, projects: projects.join(', ') },
	})
}

/** The lot's worktree root of the package the cwd is in, and the package's path in the repository. */
function seatOf(params: {
	cwd: string
	lotFolder: string
}): { root: string; packagePath: string } | undefined {
	const { cwd, lotFolder } = params
	const worktree = readIdentity({ lotFolder })?.worktree
	const packageRoot = packageRootOf(cwd)
	const top = workTreeHolding({ from: cwd })
	if (typeof worktree !== 'string' || packageRoot === undefined || top === undefined)
		return undefined
	const packagePath = relative(realPathOf(top), realPathOf(packageRoot))
	return { root: packagePath === '' ? worktree : join(worktree, packagePath), packagePath }
}
