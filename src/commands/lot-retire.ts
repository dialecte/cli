/**
 * `lot gone <case> <reason> --by <who> --lot <lot>`: a person retires the red receipts of a case that left its test
 * file, so that nothing counts or carries them.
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
	RETIRE_VERB,
} from './lot-retire-parts.constants.ts'
import { RETIRE_LINES } from './lot-retire.constants.ts'
import { LOT_ACCEPT_SIGNATURE_OPTIONS } from './lot.constants.ts'

import type { CommandResult } from '../lib/command-result.types.ts'
import type { RetiredRed } from '../lib/tdd/retired-reds.types.ts'
import type { TddLedger, TestCaseId } from '../lib/tdd/tdd.types.ts'
import type { RetireWords } from './lot-retire.types.ts'

/** The retirement of the case the words name, in the lot the words name. */
export async function runLotRetire(params: {
	cwd: string
	words: readonly string[]
	now: Date
}): Promise<CommandResult> {
	const { cwd, now } = params
	const parsed = retireWordsOf(params.words)
	if (parsed === undefined || parsed.words.length !== 2 || parsed.words.some(isBlank))
		return { exitCode: 2, output: renderLotUsage() }
	const [entry, reason] = parsed.words
	if (parsed.by === undefined)
		return resultOf({ exitCode: 2, lines: [noSignatureLineOf({ cwd, entry, reason })] })
	const { by } = parsed
	const required = requireLot({ argument: parsed.lot, cwd, mode: 'write' })
	if ('exitCode' in required) return required
	const lotFolder = required.lot
	const refusal = signerRefusalOf({ form: 'gone', verb: RETIRE_VERB, by, cwd, lotFolder })
	if (refusal !== undefined) return resultOf({ exitCode: 2, lines: [refusal] })
	const seat = seatOf({ cwd, lotFolder })
	if (seat === undefined) return failureResultOf({ failure: RETIRE_NO_WORKTREE_FAILURE })
	const ledger = readLedger(seat.root)
	if ('failure' in ledger) return failureResultOf({ failure: ledger.failure })
	// the case is read among the package's cases with a red receipt: what a retirement acts on
	const reds = ledgerCasesOf({ ledger, kind: 'red' })
	const resolved = resolveCaseId({ written: entry, known: reds, projects: 'exact' })
	if (!('cases' in resolved))
		return resultOf({
			exitCode: 2,
			lines: [
				noRedLineOf({
					ledger,
					testCase: caseReadingOf({ written: entry, known: reds }),
					entry,
					lot: basename(lotFolder),
				}),
				caseIdRefusalOf({ written: entry, resolution: resolved, known: reds }),
			],
		})
	const [testCase] = resolved.cases
	// the case's file as it is before the listing: the line is appended only while it is still the one judged
	const fileBefore = caseFileHashOf({ root: seat.root, file: testCase.file })
	const listed = await readCaseHashes({ root: seat.root })
	if ('failure' in listed) return failureResultOf({ failure: listed.failure })
	const moved = caseFileMovedRefusalOf({ root: seat.root, file: testCase.file, before: fileBefore })
	if (moved !== undefined) return lotFailureExit({ lines: [moved], json: false })
	const retired = readRetiredReds({ lotFolder, package: seat.packagePath })
	const refused = retireRefusalOf({
		ledger,
		retired,
		testCase,
		stillListed: listed.hashes.has(caseLabel(testCase)),
		entry,
		lot: basename(lotFolder),
	})
	if (refused !== undefined) return resultOf({ exitCode: 2, lines: [refused] })
	return writeRetirement({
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

/** Appends the retirement line to the lot store and prints the success line; a store failure is the failure result. */
function writeRetirement(params: {
	lotFolder: string
	packagePath: string
	ledger: TddLedger
	testCase: TestCaseId
	entry: string
	reason: string
	by: string
	now: Date
}): CommandResult {
	const { lotFolder, ledger, testCase, entry, reason, by } = params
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
		return failureResultOf({ failure: error instanceof Error ? error.message : String(error) })
	}
	return resultOf({
		exitCode: 0,
		lines: [
			fillMessage({
				template: RETIRE_LINES.retired,
				values: { case: entry, redAt: redAt ?? '', by },
			}),
		],
	})
}

/**
 * Why the retirement is refused, first match: no red receipt, already covered, still listed; undefined when it
 * stands. `entry` is the case as typed and `lot` the lot's name, both printed in the lines.
 */
function retireRefusalOf(params: {
	ledger: TddLedger
	retired: readonly RetiredRed[]
	testCase: TestCaseId
	stillListed: boolean
	entry: string
	lot: string
}): string | undefined {
	const { ledger, retired, testCase, entry, lot } = params
	const reds = receiptsOf({ ledger, testCase }).filter((receipt) => receipt.kind === 'red')
	if (reds.length === 0) return noRedLineOf({ ledger, testCase, entry, lot })
	const redAt = latestAt(reds) ?? ''
	const cut = retiredCutOf({ retired, testCase })
	if (cut !== undefined && redAt <= cut)
		return fillMessage({ template: RETIRE_LINES.already, values: { case: entry, redAt } })
	if (params.stillListed)
		return fillMessage({ template: RETIRE_LINES.stillListed, values: { case: entry } })
	return undefined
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
function failureResultOf(params: { failure: string }): CommandResult {
	return resultOf({
		exitCode: 1,
		lines: [fillMessage({ template: RETIRE_LINES.listingFailure, values: params })],
	})
}

/** The line that tells a lane to hand the retirement to a person, naming the full form with its words quoted. */
function noSignatureLineOf(params: { cwd: string; entry: string; reason: string }): string {
	const { cwd } = params
	const main = mainCheckoutPlaceOf({ cwd })?.main
	const lotFolder = ownLotFolderOf({ cwd })
	return fillMessage({
		template: RETIRE_LINES.noSignature,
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
	ledger: TddLedger
	testCase: TestCaseId
	entry: string
	lot: string
}): string {
	const { ledger, testCase, entry, lot } = params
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
		return fillMessage({ template: RETIRE_LINES.noRed, values: { case: entry, lot } })
	return fillMessage({
		template: RETIRE_LINES.noRedProjects,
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
