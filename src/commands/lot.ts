import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { basename, join, relative } from 'node:path'
import { createInterface } from 'node:readline/promises'

import { floorRefusalResultOf } from '../lib/cli-floor/cli-floor.ts'
import { placeRefusalOf } from '../lib/cli-floor/verb-places.ts'
import { closestNames } from '../lib/closest-names.ts'
import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { resultOf } from '../lib/command-result.ts'
import { approvalDesignOf, ownLotFolderOf } from '../lib/design/design-gate.ts'
import { isFolder, realPathOf } from '../lib/file-system.ts'
import { createHost } from '../lib/host/select-host.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { statusLandingOf } from '../lib/landing/lot-landing.ts'
import { withSettledLines } from '../lib/landing/met-lots.ts'
import { MUTATION_MODES } from '../lib/mutation/mutation.constants.ts'
import { readPackagePrefix } from '../lib/package-path.ts'
import { packageRootOf } from '../lib/package-root.ts'
import { printCommandResult } from '../lib/print/command-output.ts'
import { linesOf, textOf } from '../lib/print/print.ts'
import { formOfLotVerb } from '../lib/review-rounds/review-round-verbs.ts'
import { REVIEW_ROUND_VALUE_OPTIONS } from '../lib/review-rounds/review-rounds.constants.ts'
import { effortOfClass, isEffort } from '../lib/risk/risk-records.ts'
import { lotLocalTestsOf } from '../lib/session/local-test-set.ts'
import { shellWord } from '../lib/shell-quote.ts'
import { BRIEF_EFFORTS } from '../lib/store/brief.constants.ts'
import { caseFileHashOf, caseFileMovedRefusalOf } from '../lib/store/case-file-hash.ts'
import { readIdentity } from '../lib/store/identity.ts'
import { lockFolderOf } from '../lib/store/lock-folder.ts'
import { lotFailureExit, lotRefusalExit, lotUsageExit } from '../lib/store/lot-exits.ts'
import { answerNextOf } from '../lib/store/lot-next.ts'
import { readLotStateInput, registryOfLotFolder } from '../lib/store/lot-records.ts'
import { requireLot, resolveLot } from '../lib/store/resolve-lot.ts'
import { takeWorktreeRunLock } from '../lib/store/run-lock.ts'
import {
	lotWorkplaceOf,
	mainCheckoutPlaceOf,
	signerRefusalOf,
	signerKindOf,
} from '../lib/store/signer-rules.ts'
import { listLotIdentities, locateStore, workTreeHolding } from '../lib/store/store-folder.ts'
import { updateRecord } from '../lib/store/update-record.ts'
import {
	acceptEvidenceOf,
	appendAcceptLine,
	lastRedReceiptOf,
	readAcceptLines,
} from '../lib/tdd/accept-evidence.ts'
import { CASE_ID_OUTSIDE_CHANGE } from '../lib/tdd/case-id.constants.ts'
import {
	caseIdRefusalOf,
	caseLabel,
	isCaseForm,
	ledgerCasesOf,
	namesCase,
	resolveCaseId,
	sameCaseId,
	splitCaseId,
	storedCaseIdOf,
} from '../lib/tdd/case-id.ts'
import { countingReceipts, receiptsOf } from '../lib/tdd/counting-receipts.ts'
import {
	appendRevisionLine,
	foldedLinesOf,
	readMovedEntries,
	readRevisions,
	verifiedEntriesOf,
} from '../lib/tdd/lot-declaration.ts'
import {
	chainKnownOf,
	chainReadingOf,
	movedSourcesOf,
	sameChainCase,
} from '../lib/tdd/moved-chain.ts'
import { readRetiredReds } from '../lib/tdd/retired-reds.ts'
import { findRoundRed } from '../lib/tdd/round-red.ts'
import { ANSWERS_SEPARATOR, STATION_ENDED_FIRST } from '../lib/tdd/route-notes.constants.ts'
import { isTestFile, readLedger } from '../lib/tdd/tdd-files.ts'
import { readCaseHashes } from '../lib/tdd/tdd-state.ts'
import {
	ACCEPT_EVIDENCE_NONE,
	ACCEPT_REASON_PREFIXES,
	GLOB_MAGIC_PATTERN,
	LEDGER_VERSION,
	LOT_VERBS,
	PASSES_ON_BASE_TOO_AFTER_RED,
	PASSES_ON_BASE_TOO_AFTER_RED_PRIOR,
	ROUND_EVIDENCE_PREFIX,
} from '../lib/tdd/tdd.constants.ts'
import { LOT_FILE } from '../lib/worktree/worktree.constants.ts'
import { lotAnswer } from './lot-answer.ts'
import { runLotApprove } from './lot-approve.ts'
import { runLotBrief } from './lot-brief.ts'
import { runLotClose } from './lot-close.ts'
import { runLotDescribe } from './lot-describe.ts'
import { runLotDesign } from './lot-design.ts'
import { lotExport } from './lot-export.ts'
import { lotForecast } from './lot-forecast.ts'
import { runLotKeepDecision } from './lot-keep-decision.ts'
import { runLotLand } from './lot-land.ts'
import { lotOptionRefusalOf } from './lot-options.ts'
import { lotPrime } from './lot-prime.ts'
import { runLotPrune } from './lot-prune.ts'
import { lotRenew } from './lot-renew.ts'
import { lotReport } from './lot-report.ts'
import { lotResult } from './lot-result.ts'
import { RETIRE_VERB, VOID_VERB } from './lot-retire-parts.constants.ts'
import { runLotRetire } from './lot-retire.ts'
import { runLotReview } from './lot-review.ts'
import { LOT_RISK_EFFORT_OPTION, LOT_RISK_VALUE_OPTIONS } from './lot-risk.constants.ts'
import { runLotRisk } from './lot-risk.ts'
import { runLotScope } from './lot-scope.ts'
import { lotSession } from './lot-session.ts'
import { runLotSettings } from './lot-settings.ts'
import {
	START_EFFORT_ATTEMPTS,
	START_EFFORT_PROMPT,
	START_NO_ANSWER,
	START_USAGE_REASONS,
} from './lot-start.constants.ts'
import { askedClassOf, finishStart, prepareStart, startLot } from './lot-start.ts'
import { lotStation } from './lot-station.ts'
import { lotStats } from './lot-stats.ts'
import { lotStatus } from './lot-status.ts'
import { lotStop } from './lot-stop.ts'
import { runLotVerify } from './lot-verify.ts'
import { waitLot } from './lot-wait.ts'
import {
	ACCEPT_OUTSIDE_LOT_WORKTREE,
	LOT_ACCEPT_LISTING_FAILURE,
	LOT_ACCEPT_SIGNATURE_OPTIONS,
	ACCEPT_SIGNER_ROUTES,
	LOT_ACCEPT_VERB,
	LOT_CASE_LIST_VERBS,
	LOT_MOVED_GLOB_FROM,
	LOT_MOVED_LISTING_FAILURE,
	LOT_MOVED_LOOP,
	LOT_MOVED_MIXED,
	LOT_NOT_RUN_BY_RUN_LOT,
	LOT_REMOVE_CLOSEST_LIMIT,
	LOT_REMOVE_KEYS,
	LOT_DECLARATION_LINES,
	LOT_REMOVE_LINES,
	LOT_WRITTEN_LINE,
	LOT_REMOVE_OPTION,
	LOT_REVISED_LISTING_FAILURE,
	LOT_REVISED_ANSWERED_STARTS,
	LOT_REVISED_FROM,
	LOT_REVISED_REFUSALS,
	NO_RUNNING_STATION,
	PERSON_ACCEPT_RED_REFUSALS,
} from './lot.constants.ts'
import { runRecap } from './recap.ts'
import { runRecordVerb } from './record.ts'
import { runDelta } from './review.ts'
import { testStationRouteOf } from './test-station-route.ts'

/**
 * `dialecte lot exempt <reason>` / `lot accept <case> <reason>` / `lot revised <case|file|glob> <reason>` /
 * `lot gone <file|glob> <reason>` / `lot moved <from> <to> <reason>` / `lot mutation <off|changed|audit|gate>`: writes the lot declaration `.dialecte/lot.json` of the package in the
 * current folder, formatted, keeping what it already holds. An acceptance names one case; a revision a
 * case, a file or a glob; a gone entry a file or a glob (`lot gone|voided <case> <reason> --by <who> --lot <lot>` is a person's retirement of a red, run by `runLotRetire`); a moved entry two cases, or a file and the file
 * or glob its cases moved to (`tdd red` carries their red). `lot accept|revised|gone|moved --remove <entry>`
 * drops the entry written exactly so (a list left empty leaves the file): a receipt only ever exempts, so its removal
 * makes tdd and the gate stricter and needs no proof.
 * The review rounds' verbs, in the lot's hand-over folder (the table of the renamed forms lists them): the
 * ones that write there run by `runRecordVerb`, `lot delta` by `runDelta`, `lot recap` by `runRecap`;
 * `lot close <hand-over name|index>...` by `runLotClose`; `lot start <brief.json>` by `startLot`, `lot status <id>`
 * by `lotStatus`, `lot answer <id> <question> "<answer>"` by `lotAnswer`, `lot result <id>` by `lotResult`, `lot stop <id> --reason
 * <text>` by `lotStop`; `lot wait <id>` by `waitLot`, the one
 * asynchronous verb (`run` awaits it; `runLot` stays synchronous for the others). A review rounds' verb takes `<id|folder>`: an id resolves to its lot folder first.
 * The usage is the map's lot section.
 */
import type { RiskLineClass } from '../factory/json-schema/generated/risk-line.schema.generated.ts'
import type { DeclaredRenamedForm } from '../lib/command-map/command-map.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { HandoverProbe } from '../lib/handover/handover.types.ts'
import type { HostAdapter } from '../lib/host/host.types.ts'
import type { BriefEffort } from '../lib/store/brief.types.ts'
import type { LotIdentity, ResolveMode } from '../lib/store/store.types.ts'
import type { AcceptStoreLine } from '../lib/tdd/accept-evidence.types.ts'
import type {
	CaseListing,
	CaseIdProjects,
	LotCaseEntry,
	LotCaseList,
	LotDeclarationToWrite,
	LotGoneEntry,
	LotMovedEntry,
	TddLedger,
	TddReceipt,
	HashedTestCase,
	TestCaseId,
} from '../lib/tdd/tdd.types.ts'
import type {
	AskFunction,
	DeclarationChange,
	DeclarationOfText,
	RemovableList,
	RunLotCommandParams,
} from './lot.types.ts'
import type { TestStationRoute } from './test-station-route.types.ts'

export async function run(argv: string[]): Promise<void> {
	const [verb, ...words] = argv
	const cliPath = realpathSync(process.argv[1])
	// a cli older than a repository the invocation reaches asks for runs no verb (wait included)
	const floorRefusal = floorRefusalResultOf({
		cwd: process.cwd(),
		argv,
		command: 'lot',
		invokedPath: process.argv[1],
	})
	// `wait` sleeps between its reads and tells its progress on standard error when that is a terminal
	const result =
		floorRefusal !== undefined
			? floorRefusal
			: verb === 'wait'
				? await waitLot({ cwd: process.cwd(), argv: words, isTerminal: process.stderr.isTTY })
				: await runLotCommand({
						argv,
						cwd: process.cwd(),
						isTerminal: process.stdin.isTTY === true && process.stdout.isTTY === true,
						ask: askOnTerminal,
						cliPath,
					})
	await printCommandResult({ result })
}

/**
 * The entry of `dialecte lot` with its questions: `lot start` on a terminal asks the effort (D13) when neither
 * `--effort`, `--json`, `--dry-run` nor the brief names one, and passes the answer on; every other verb is `runLot`
 * (`wait` is awaited by `run`, its terminal being standard error).
 */
export async function runLotCommand(params: RunLotCommandParams): Promise<CommandResult> {
	const optionRefusal = lotOptionRefusalOf({ argv: params.argv })
	if (optionRefusal !== undefined) return optionRefusal
	const [verb, ...words] = params.argv
	if (isRetirement({ verb, words }))
		return await runLotRetire({
			mode: verb === VOID_VERB ? VOID_VERB : RETIRE_VERB,
			cwd: params.cwd,
			words,
			now: params.now ?? new Date(),
		})
	if (isCaseFormMove({ verb, words })) return await writeCaseMove({ cwd: params.cwd, words })
	if (isCaseListVerb(verb))
		return await runCaseListVerb({
			cwd: params.cwd,
			list: verb,
			words,
			now: params.now ?? new Date(),
		})
	if (verb !== 'start' || !params.isTerminal)
		return runLot({
			cwd: params.cwd,
			argv: params.argv,
			now: params.now,
			cliPath: params.cliPath,
		})
	const prepared = prepareStart({ cwd: params.cwd, argv: words, now: params.now })
	if ('exit' in prepared) return prepared.exit
	const riskClass = askedClassOf(prepared.prepared)
	if (riskClass === undefined) return finishStart({ prepared: prepared.prepared })
	// the lots the scope met that merged on the host may be settled already: named on every exit
	const { settle } = prepared.prepared
	function settled(result: CommandResult): CommandResult {
		return withSettledLines({ result, settle, json: false })
	}
	let asked: BriefEffort | undefined
	try {
		asked = await askEffort({ riskClass, ask: params.ask })
	} catch {
		// the input closed before an answer (D22): nothing more written
		return settled(lotRefusalExit({ lines: [START_NO_ANSWER], json: false }))
	}
	if (asked === undefined)
		return settled(
			lotUsageExit({
				reason: fillMessage({
					template: START_USAGE_REASONS.asked,
					values: { efforts: BRIEF_EFFORTS.join(', '), attempts: String(START_EFFORT_ATTEMPTS) },
				}),
				json: false,
			}),
		)
	return finishStart({ prepared: prepared.prepared, asked })
}

/**
 * The effort a terminal answers for `riskClass`: an empty answer takes the class's effort, a word out of the efforts
 * asks again; undefined after `START_EFFORT_ATTEMPTS` such words. Throws what `ask` throws (its input closed).
 */
async function askEffort(params: {
	riskClass: RiskLineClass
	ask: AskFunction
}): Promise<BriefEffort | undefined> {
	const fallback = effortOfClass({ riskClass: params.riskClass })
	const prompt = fillMessage({
		template: START_EFFORT_PROMPT,
		values: { class: params.riskClass, effort: fallback },
	})
	for (let attempt = 0; attempt < START_EFFORT_ATTEMPTS; attempt++) {
		const answer = await params.ask({ prompt })
		const word = answer.trim()
		if (word === '') return fallback
		if (isEffort(word)) return word
	}
	return undefined
}

/** One question on the process's terminal: the prompt on standard output, the line read from standard input. */
async function askOnTerminal(params: { prompt: string }): Promise<string> {
	const terminal = createInterface({ input: process.stdin, output: process.stdout })
	try {
		return await terminal.question(params.prompt)
	} finally {
		terminal.close()
	}
}

export function runLot(params: {
	cwd: string
	argv: string[]
	now?: Date
	/** The repository-cli probe of `lot result`'s card; the real one when left out. */
	probe?: HandoverProbe
	/** The cli named in `lot result`'s card when the repository's own cannot run hand-overs. */
	cliPath?: string
	/** Where lots land, asked by `lot status` (the stack parent's change request) and `lot close`; default: the repository's host. */
	host?: HostAdapter
	/** The shared temporary folders `lot design` refuses a design in; default `/tmp` and `/private/tmp`. */
	sharedTemporaryRoots?: readonly string[]
}): CommandResult {
	const refusal = placeRefusalOf({ cwd: params.cwd, argv: params.argv })
	if (refusal !== undefined) return refusal
	const [verb, ...words] = params.argv
	// accept, revised and the case forms of gone and moved read the cases in process: a sync caller cannot wait on them
	if (isCaseListVerb(verb) || isRetirement({ verb, words }) || isCaseFormMove({ verb, words }))
		return resultOf({
			exitCode: 2,
			lines: [fillMessage({ template: LOT_NOT_RUN_BY_RUN_LOT, values: { verb } })],
		})
	if (verb === 'close')
		return runLotClose({ cwd: params.cwd, argv: words, now: params.now, host: params.host })
	if (verb === 'land') return runLotLand({ cwd: params.cwd, argv: words, host: params.host })
	if (verb === 'prune')
		return runLotPrune({ cwd: params.cwd, argv: words, now: params.now, host: params.host })
	if (verb === 'describe') return runLotDescribe({ cwd: params.cwd, argv: words })
	if (verb === 'review') return runLotReview({ cwd: params.cwd, argv: words, now: params.now })
	if (verb === 'approve') return runLotApprove({ cwd: params.cwd, argv: words, now: params.now })
	if (verb === 'design')
		return runLotDesign({
			cwd: params.cwd,
			argv: words,
			now: params.now,
			sharedTemporaryRoots: params.sharedTemporaryRoots,
		})
	if (verb === 'brief') return runLotBrief({ cwd: params.cwd, argv: words, now: params.now })
	if (verb === 'start')
		return startLot({
			cwd: params.cwd,
			argv: words,
			now: params.now,
			...(params.host !== undefined && { seams: { host: params.host } }),
		})
	if (verb === 'status')
		return lotStatus({
			cwd: params.cwd,
			argv: words,
			localTestsOf: lotLocalTestsOf,
			landing: {
				...statusLandingOf(params.host ?? createHost()),
				designNextOf: function designNextOf(read) {
					return approvalDesignOf(read)?.next
				},
			},
		})
	if (verb === 'answer') return lotAnswer({ cwd: params.cwd, argv: words, now: params.now })
	if (verb === 'stop') return lotStop({ cwd: params.cwd, argv: words, now: params.now })
	if (verb === 'prime') return lotPrime({ cwd: params.cwd, argv: words, now: params.now })
	if (verb === 'session') return lotSession({ cwd: params.cwd, argv: words, now: params.now })
	if (verb === 'renew') return lotRenew({ cwd: params.cwd, argv: words, now: params.now })
	if (verb === 'station')
		return lotStation({ cwd: params.cwd, argv: words, now: params.now, host: params.host })
	if (verb === 'report') return lotReport({ cwd: params.cwd, argv: words, now: params.now })
	if (verb === 'stats') return lotStats({ cwd: params.cwd, argv: words, now: params.now })
	if (verb === 'export') return lotExport({ cwd: params.cwd, argv: words })
	if (verb === 'forecast') return lotForecast({ cwd: params.cwd, argv: words, now: params.now })
	if (verb === 'result')
		return lotResult({
			cwd: params.cwd,
			argv: words,
			probe: params.probe,
			cliPath: params.cliPath,
		})
	if (verb === 'verify') {
		const resolved = resolveFolderWord({ cwd: params.cwd, words, mode: 'write' })
		if ('exitCode' in resolved) return resolved
		const result = runLotVerify({ ...params, argv: resolved.words, typed: words })
		if (resolved.note === undefined) return result
		return { ...result, output: textOf([resolved.note, ...linesOf(result.output)]) }
	}
	if (verb === 'risk') return runRiskVerb({ cwd: params.cwd, words, now: params.now })
	if (verb === 'scope')
		return runLotScope({
			cwd: params.cwd,
			argv: words,
			now: params.now,
			...(params.host !== undefined && { seams: { host: params.host } }),
		})
	if (verb === 'settings') return runLotSettings({ cwd: params.cwd, argv: words, now: params.now })
	if (verb === 'keep' || verb === 'unkeep')
		return runLotKeepDecision({ cwd: params.cwd, argv: [verb, ...words], now: params.now })
	const reviewRound = runReviewRoundVerb({ cwd: params.cwd, verb, words, now: params.now })
	if (reviewRound) return reviewRound
	const mutationRefusal = verb === 'mutation' ? refuseMutationWords(words) : undefined
	if (mutationRefusal) return resultOf({ exitCode: 2, lines: [`lot: ${mutationRefusal}`] })
	return runDeclarationVerb({ cwd: params.cwd, verb, words })
}

/**
 * The verbs of the lot declaration (`LOT_VERBS`) that read no case: `gone`, `moved`, `mutation`, `exempt`; the words
 * checked and the lot file read, then the entry written or (`--remove`) dropped; usage for a verb it does not know or
 * the wrong number of words. `accept`, `revised` and a `moved` of two cases never reach it: only `runLotCommand` runs
 * them (`runCaseListVerb`, `writeCaseMove`).
 */
function runDeclarationVerb(params: {
	cwd: string
	verb: string | undefined
	words: string[]
}): CommandResult {
	const { verb, words } = params
	const gone = verb === 'gone'
	const moved = verb === 'moved'
	if ((gone || moved) && words[0] === LOT_REMOVE_OPTION) {
		const removable: RemovableList = gone ? 'gone' : 'moved'
		const named = words.slice(1)
		if (isRemoveUsage({ list: removable, named })) return { exitCode: 2, output: renderLotUsage() }
		const read = readLotDeclarationToWrite({ cwd: params.cwd })
		if ('exitCode' in read) return read
		return removeEntry({ read, list: removable, words: named })
	}
	if (!LOT_VERBS.includes(verb ?? '') || words.length !== (moved ? 3 : gone ? 2 : 1))
		return { exitCode: 2, output: renderLotUsage() }
	if (
		moved &&
		(isCaseForm(words[0]) !== isCaseForm(words[1]) || words.some((word) => word.trim() === ''))
	)
		return resultOf({
			exitCode: 2,
			lines: [
				LOT_MOVED_MIXED.replace('{from}', () => JSON.stringify(words[0])).replace('{to}', () =>
					JSON.stringify(words[1]),
				),
			],
		})
	if (moved && !isCaseForm(words[0]) && GLOB_MAGIC_PATTERN.test(words[0]))
		return resultOf({
			exitCode: 2,
			lines: [LOT_MOVED_GLOB_FROM.replace('{from}', () => JSON.stringify(words[0]))],
		})
	if (gone && words[0].trim() === '')
		return resultOf({ exitCode: 2, lines: [`lot: ${verb} needs a case, a file or a glob first`] })
	const read = readLotDeclarationToWrite({ cwd: params.cwd })
	if ('exitCode' in read) return read
	return writeDeclared({ read, verb: verb ?? '', words })
}

/** `lot gone|voided <case> ...`: the retirement of a red, told from a file or glob form by what its first word names. */
function isRetirement(params: { verb: string | undefined; words: readonly string[] }): boolean {
	const { verb } = params
	return (verb === RETIRE_VERB || verb === VOID_VERB) && isCaseForm(params.words[0] ?? '')
}

/**
 * `lot moved <from> <to> <reason>` whose words pass the sync checks and both name cases: resolved against the cases, run
 * only by `runLotCommand`. A usage, mixed, blank, file or glob form keeps the sync path.
 */
function isCaseFormMove(params: { verb: string | undefined; words: readonly string[] }): boolean {
	const { words } = params
	return (
		params.verb === 'moved' &&
		words.length === 3 &&
		isCaseForm(words[0]) &&
		isCaseForm(words[1]) &&
		words.every((word) => word.trim() !== '')
	)
}

/**
 * `lot moved <from> <to> <reason>`, both cases (design CID-1 3.3, 3.4): `from` read among the package's cases with a red
 * receipt, `to` among the change's cases now, both in every project; each stored as its canonical id (`storedCaseIdOf`:
 * no suffix when written without one). An id naming no case, or a `to` outside the change, is refused, nothing written.
 */
async function writeCaseMove(params: { cwd: string; words: string[] }): Promise<CommandResult> {
	const read = readLotDeclarationToWrite({ cwd: params.cwd })
	if ('exitCode' in read) return read
	// the move's listing runs under the lot's run lock, taken after lot.json's declaration is read and before the listing
	const lock = takeWorktreeRunLock({ worktree: read.root, json: false })
	if ('refusal' in lock) return lock.refusal
	try {
		return await writeCaseMoveHeld({ read, words: params.words })
	} finally {
		lock.release()
	}
}

/** The case-form move, run under the lot's run lock. */
async function writeCaseMoveHeld(params: {
	read: LotDeclarationToWrite
	words: string[]
}): Promise<CommandResult> {
	const [from, to, reason] = params.words
	const { read } = params
	const { root } = read
	const ledger = readLedger(root)
	if ('failure' in ledger) return movedListingFailureOf(ledger.failure)
	const reds = ledgerCasesOf({ ledger, kind: 'red' })
	const entries = readMovedEntries(root)
	if ('failure' in entries) return movedListingFailureOf(entries.failure)
	// the to-case's file as it is before the listing: the move is written only while it is still the one
	const toFile = splitCaseId(to).file
	const fileBefore = caseFileHashOf({ root, file: toFile })
	// the change listing first: an accepted case is a source only once it has left the change (a move, never a copy)
	const listing = await readCaseHashes({ root })
	if ('failure' in listing) return movedListingFailureOf(listing.failure)
	const moved = caseFileMovedRefusalOf({ root, file: toFile, before: fileBefore })
	if (moved !== undefined) return lotFailureExit({ lines: [moved], json: false })
	const inChange = [...listing.hashes.values()].map((hashed) => hashed.testCase)
	const known = chainKnownOf({ ledger, cases: inChange })
	const sources = movableFromsOf({
		reds,
		accepted: read.declaration.accept,
		entries,
		inChange,
		known,
	})
	const fromResolved = resolveCaseId({ written: from, known: sources, projects: 'every' })
	if (!('cases' in fromResolved))
		return resultOf({
			exitCode: 2,
			lines: [caseIdRefusalOf({ written: from, resolution: fromResolved, known: sources })],
		})
	const toResolved = namedInChange({ root, written: to, listing, projects: 'every' })
	if ('refusal' in toResolved) return resultOf({ exitCode: 2, lines: [toResolved.refusal] })
	const loop = movedLoopOf({
		entries,
		froms: fromResolved.cases,
		tos: toResolved.cases,
		known,
	})
	if (loop)
		return resultOf({
			exitCode: 2,
			lines: [
				fillMessage({
					template: LOT_MOVED_LOOP,
					values: {
						from: JSON.stringify(from),
						to: JSON.stringify(to),
						hopFrom: JSON.stringify(loop.from),
						hopTo: JSON.stringify(loop.to),
					},
				}),
			],
		})
	return writeDeclared({
		read,
		verb: 'moved',
		words: [
			storedCaseIdOf({ written: from, cases: fromResolved.cases }),
			storedCaseIdOf({ written: to, cases: toResolved.cases }),
			reason,
		],
	})
}

/**
 * The cases a `lot moved` may take as its `from`: those holding a red, those with a declared `accept` entry (an
 * accepted case has no red) and has left the change, and those that are the `to` of a declared case entry (a chain's
 * middle), each once.
 */
function movableFromsOf(params: {
	reds: readonly TestCaseId[]
	accepted: unknown
	entries: readonly LotMovedEntry[]
	/** The cases of the change now: an accepted case still among them is a copy, no source. */
	inChange: readonly TestCaseId[]
	/** The one `known` list of the call chain (`chainKnownOf`). */
	known: readonly TestCaseId[]
}): TestCaseId[] {
	const writtenAccepts = (Array.isArray(params.accepted) ? params.accepted : []).flatMap(
		function acceptedCaseOf(entry: unknown): string[] {
			const written = (entry as { case?: unknown } | null)?.case
			if (typeof written !== 'string' || !isCaseForm(written)) return []
			const kept = params.inChange.some((testCase) => namesCase({ written, testCase }))
			return kept ? [] : [written]
		},
	)
	const writtenTos = params.entries.map((entry) => entry.to).filter(isCaseForm)
	const movable = [...params.reds]
	for (const written of [...writtenAccepts, ...writtenTos]) {
		const testCase = chainReadingOf({ written, known: params.known })
		if (!movable.some((source) => sameTestCase({ left: source, right: testCase })))
			movable.push(testCase)
	}
	return movable
}

/** Whether two cases print the same label (file, name, project). */
function sameTestCase(params: { left: TestCaseId; right: TestCaseId }): boolean {
	return sameCaseId({ left: caseLabel(params.left), right: caseLabel(params.right) })
}

/**
 * The declared hop a move `froms` to `tos` would close a loop with: a `to` that is already among the sources of the
 * `from` through the entries, other than by a direct reverse of a declared hop (a rename back). The hop is the entry
 * leaving that `to`.
 */
function movedLoopOf(params: {
	entries: readonly LotMovedEntry[]
	froms: readonly TestCaseId[]
	tos: readonly TestCaseId[]
	known: readonly TestCaseId[]
}): LotMovedEntry | undefined {
	for (const from of params.froms) {
		const sources = movedSourcesOf({ entries: params.entries, target: from, known: params.known })
		const looping = sources.find(function closesLoop(source) {
			const reachesTo = params.tos.some((to) => sameChainCase({ left: source.from, right: to }))
			const entryTo = chainReadingOf({ written: source.entry.to, known: params.known })
			return reachesTo && !sameChainCase({ left: entryTo, right: from })
		})
		if (looping) return looping.entry
	}
	return undefined
}

/** The result of a case-form move whose ledger or cases could not be read. */
function movedListingFailureOf(failure: string): CommandResult {
	return resultOf({
		exitCode: 1,
		lines: [fillMessage({ template: LOT_MOVED_LISTING_FAILURE, values: { failure } })],
	})
}

/**
 * The cases of the change now (`listing`) that `written` names (`resolveCaseId`), or the line why none:
 * - the file is a test file the change leaves alone: `CASE_ID_OUTSIDE_CHANGE`;
 * - else no such case id with the nearest (or none the file holds), or ambiguous.
 */
function namedInChange(params: {
	root: string
	written: string
	listing: CaseListing
	projects: CaseIdProjects
}): { cases: HashedTestCase[] } | { refusal: string } {
	const { root, written, listing } = params
	const known = [...listing.hashes.values()].map(function hashedCase(hashed) {
		return { ...hashed.testCase, caseHash: hashed.caseHash }
	})
	const resolution = resolveCaseId({ written, known, projects: params.projects })
	if ('cases' in resolution) return resolution
	const { file } = splitCaseId(written)
	if ('unknown' in resolution && !known.some((testCase) => testCase.file === file)) {
		if (!listing.files.includes(file) && isTestFile({ root, file }) && existsSync(join(root, file)))
			return { refusal: fillMessage({ template: CASE_ID_OUTSIDE_CHANGE, values: { file } }) }
	}
	return { refusal: caseIdRefusalOf({ written, resolution, known }) }
}

/** The one case of the change `written` names, with its hash now, or the line why none (`namedInChange`, exact). */
function oneNamedInChange(params: {
	root: string
	written: string
	listing: CaseListing
}): { testCase: TestCaseId; caseHash: string } | { refusal: string } {
	const resolved = namedInChange({ ...params, projects: 'exact' })
	if ('refusal' in resolved) return resolved
	const [{ caseHash, ...testCase }] = resolved.cases
	return { testCase, caseHash }
}

/** The case lists whose verbs read the cases in process, run only by `runLotCommand`. */
function isCaseListVerb(verb: string | undefined): verb is LotCaseList {
	return LOT_CASE_LIST_VERBS.some((list) => list === verb)
}

/** `lot <list> --remove <named>...` with a wrong count of words, or an empty one: a usage exit. */
function isRemoveUsage(params: { list: RemovableList; named: readonly string[] }): boolean {
	return (
		params.named.length !== LOT_REMOVE_KEYS[params.list].length ||
		params.named.some((word) => word.trim() === '')
	)
}

/**
 * `lot accept` and `lot revised` (design LEH-SKW A1, A2, D3): the words checked and the lot file read, then an
 * accept's evidence (the case's hash read in process) or a revision's running test-writer station, then the entry
 * written or (`--remove`) dropped, with its line in the lot store.
 */
async function runCaseListVerb(params: {
	cwd: string
	list: LotCaseList
	words: string[]
	now: Date
}): Promise<CommandResult> {
	const { list, now } = params
	const signature =
		list === 'accept' ? signatureOf(params.words) : { words: params.words, by: undefined }
	if (signature === undefined) return { exitCode: 2, output: renderLotUsage() }
	const { words } = signature
	if (words[0] === LOT_REMOVE_OPTION) {
		const named = words.slice(1)
		if (signature.by !== undefined || isRemoveUsage({ list, named }))
			return { exitCode: 2, output: renderLotUsage() }
		const read = readLotDeclarationToWrite({ cwd: params.cwd })
		if ('exitCode' in read) return read
		if (list === 'revised') {
			const station = runningTestWriterOf({ cwd: params.cwd })
			if ('exitCode' in station) return station
			const removed = removeEntry({ read, list, words: named })
			if (removed.exitCode === 0)
				appendRevisionLine({
					lotFolder: station.lotFolder,
					line: { kind: 'removed', entry: named[0], at: now.toISOString() },
				})
			return removed
		}
		const removed = removeEntry({ read, list, words: named })
		const lotFolder = ownLotFolderOf({ cwd: params.cwd })
		if (removed.exitCode === 0 && lotFolder !== undefined)
			appendAcceptLine({
				lotFolder,
				line: {
					kind: 'removed',
					package: readPackagePrefix({ root: read.root }),
					case: named[0],
					at: now.toISOString(),
				},
			})
		return removed
	}
	if (words.length !== 2) return { exitCode: 2, output: renderLotUsage() }
	if (list === 'accept' && !isCaseForm(words[0]))
		return resultOf({
			exitCode: 2,
			lines: [
				`lot: a case is <file>::<name> (the file, then the full name vitest prints), not ${JSON.stringify(words[0])}`,
			],
		})
	if (words[0].trim() === '')
		return resultOf({ exitCode: 2, lines: [`lot: ${list} needs a case, a file or a glob first`] })
	if (list === 'accept' && signature.by !== undefined)
		return await writePersonAccept({
			cwd: params.cwd,
			testCase: words[0],
			reason: words[1],
			by: signature.by,
			lot: signature.lot,
			now,
		})
	const read = readLotDeclarationToWrite({ cwd: params.cwd })
	if ('exitCode' in read) return read
	if (list === 'accept')
		return await writeAccept({ cwd: params.cwd, read, testCase: words[0], reason: words[1], now })
	const station = runningTestWriterOf({ cwd: params.cwd })
	if ('exitCode' in station) return station
	const entry = await revisedEntryOf({ root: read.root, written: words[0] })
	if (typeof entry !== 'string') return entry
	const written = writeDeclared({ read, verb: list, words: [entry, words[1]] })
	if (written.exitCode === 0)
		appendRevisionLine({
			lotFolder: station.lotFolder,
			line: {
				entry,
				reason: words[1],
				at: now.toISOString(),
				station: { start: station.start },
			},
		})
	return written
}

/**
 * The entry `lot revised` stores for the word written: a file or a glob as written; a case resolved among the change's
 * cases now (exact) to its canonical label, or the refusal.
 */
async function revisedEntryOf(params: {
	root: string
	written: string
}): Promise<string | CommandResult> {
	const { root, written } = params
	if (!isCaseForm(written)) return written
	const listing = await readCaseHashes({ root })
	if ('failure' in listing)
		return resultOf({
			exitCode: 1,
			lines: [
				fillMessage({
					template: LOT_REVISED_LISTING_FAILURE,
					values: { failure: listing.failure },
				}),
			],
		})
	const resolved = oneNamedInChange({ root, written, listing })
	if ('refusal' in resolved) return resultOf({ exitCode: 2, lines: [resolved.refusal] })
	return caseLabel(resolved.testCase)
}

/**
 * The words of `lot accept` without its signature options `--by <who> --lot <lot>` (both or neither), and the signature;
 * undefined when only one is given, either is given twice or holds no value.
 */
function signatureOf(
	words: readonly string[],
): { words: string[]; by: string; lot: string } | { words: string[]; by: undefined } | undefined {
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
		if (values[key] !== undefined || value === undefined || value.trim() === '') return undefined
		values[key] = value
		index++
	}
	if (values.by === undefined && values.lot === undefined) return { words: kept, by: undefined }
	if (values.by === undefined || values.lot === undefined) return undefined
	return { words: kept, by: values.by, lot: values.lot }
}

/**
 * `lot accept <case> <reason>` in the lot's own worktree (design LEH-SKW A1): the case's hash read by one case listing,
 * a round red looked for among the repository's worktrees, then the evidence reader; with evidence the entry written
 * (its reason prefixed by what it rests on) and its line appended to the lot store, else refused with the reader's
 * line, nothing written. The case is read among the change's cases (exact) and stored by its canonical label; an
 * id naming none is refused. Outside a lot's own worktree no case of the lot can be read: refused with its own line.
 */
async function writeAccept(params: Parameters<typeof writeAcceptHeld>[0]): Promise<CommandResult> {
	// the accept's listing runs under the lot's run lock, taken after lot.json's declaration is read (by the caller) and before the listing, held until the write
	const lock = takeWorktreeRunLock({ worktree: params.read.root, json: false })
	if ('refusal' in lock) return lock.refusal
	try {
		return await writeAcceptHeld(params)
	} finally {
		lock.release()
	}
}

/** The agent accept, run under the lot's run lock. */
async function writeAcceptHeld(params: {
	cwd: string
	read: LotDeclarationToWrite
	testCase: string
	reason: string
	now: Date
}): Promise<CommandResult> {
	const { read, now } = params
	const root = read.root
	const lotFolder = ownLotFolderOf({ cwd: root })
	if (lotFolder === undefined)
		return resultOf({
			exitCode: 2,
			lines: [
				fillMessage({
					template: ACCEPT_OUTSIDE_LOT_WORKTREE,
					values: { case: shellWord(params.testCase) },
				}),
			],
		})
	// the case's file as it is before the listing: the line records it, and is written only while it is still the one
	const caseFile = splitCaseId(params.testCase).file
	const fileBefore = caseFileHashOf({ root, file: caseFile })
	const listing = await readCaseHashes({ root })
	if ('failure' in listing) return acceptListingFailureOf(listing.failure)
	const moved = caseFileMovedRefusalOf({ root, file: caseFile, before: fileBefore })
	if (moved !== undefined) return lotFailureExit({ lines: [moved], json: false })
	const named = oneNamedInChange({ root, written: params.testCase, listing })
	if ('refusal' in named) return resultOf({ exitCode: 2, lines: [named.refusal] })
	const { testCase, caseHash } = named
	const label = caseLabel(testCase)
	const packagePath = readPackagePrefix({ root })
	const fileHash = fileBefore
	const storeLines = foldedLinesOf({
		storeLines: readAcceptLines({ lotFolder, package: packagePath }),
		entry: { case: label, reason: params.reason },
	})
	const ledger = readLedgerOrEmpty(root)
	const at = now.toISOString()
	const base = {
		kind: 'accept' as const,
		package: packagePath,
		case: label,
		caseHash,
		fileHash,
		at,
	}
	const roundRed = findRoundRed({
		lotFolder,
		worktree: workTreeHolding({ from: root }) ?? root,
		packagePath,
		testCase,
		caseHash,
	})
	const roundLine: AcceptStoreLine | undefined =
		roundRed === undefined
			? undefined
			: {
					...base,
					evidence: `${ROUND_EVIDENCE_PREFIX}${roundRed.round}` as `round-${number}`,
					reason: `${fillMessage({ template: ACCEPT_REASON_PREFIXES.round, values: { round: String(roundRed.round), at: roundRed.red.at } })}${params.reason}`,
					red: roundRed.red,
				}
	const evidence = acceptEvidenceOf({
		testCase,
		current: { caseHash },
		ledger,
		storeLines: roundLine === undefined ? storeLines : [...storeLines, roundLine],
		lot: basename(lotFolder),
		retired: readRetiredReds({ lotFolder, package: packagePath }),
	})
	if ('none' in evidence) return resultOf({ exitCode: 2, lines: [evidence.none] })
	const line: AcceptStoreLine | undefined =
		evidence.evidence === 'base'
			? {
					...base,
					evidence: 'base',
					reason: `${ACCEPT_REASON_PREFIXES.base}${params.reason}`,
				}
			: evidence.evidence.startsWith(ROUND_EVIDENCE_PREFIX)
				? roundLine
				: undefined
	const written = writeDeclared({
		read,
		verb: 'accept',
		words: [label, line?.kind === 'accept' ? line.reason : params.reason],
		lotFolder,
	})
	// a refused declaration write leaves the accept store as it was
	if (written.exitCode !== 0) return written
	if (line !== undefined) appendAcceptLine({ lotFolder, line })
	return written
}

/** The ledger of the package, empty when it cannot be read. */
function readLedgerOrEmpty(root: string): TddLedger {
	const read = readLedger(root)
	return 'failure' in read ? { version: LEDGER_VERSION, entries: [] } : read
}

/** The result of an accept whose cases could not be listed. */
function acceptListingFailureOf(failure: string): CommandResult {
	return resultOf({
		exitCode: 1,
		lines: [fillMessage({ template: LOT_ACCEPT_LISTING_FAILURE, values: { failure } })],
	})
}

/**
 * The route `lot accept --by` names for a signer that is no person, before the place is judged: a lot
 * session or a station accepts without `--by` in the lot's worktree, an orchestrator hands the case to a person in the
 * main checkout; undefined for a person.
 */
function acceptSignerRouteOf(params: {
	by: string
	cwd: string
	lotFolder: string
	testCase: string
	reason: string
}): string | undefined {
	const { by, cwd, lotFolder } = params
	const kind = signerKindOf({ by })
	if (kind === 'person') return undefined
	const values = { who: by, case: shellWord(params.testCase), reason: shellWord(params.reason) }
	if (kind === 'orchestrator')
		return fillMessage({
			template: ACCEPT_SIGNER_ROUTES.orchestrator,
			values: {
				...values,
				main: shellWord(mainCheckoutPlaceOf({ cwd, lotFolder })?.main ?? ''),
				lot: shellWord(basename(lotFolder)),
			},
		})
	const identity = readIdentity({ lotFolder })
	if (ownLotFolderOf({ cwd }) === realPathOf(lotFolder))
		return fillMessage({ template: ACCEPT_SIGNER_ROUTES.sessionHere, values })
	const hasWorktree = typeof identity?.worktree === 'string'
	return fillMessage({
		template: hasWorktree ? ACCEPT_SIGNER_ROUTES.session : ACCEPT_SIGNER_ROUTES.sessionRepository,
		values: { ...values, worktree: shellWord(identity?.worktree ?? identity?.repository ?? '') },
	})
}

/**
 * `lot accept <case> <reason> --by <who> --lot <lot>` (design LEH-SKW A1 row 4, 0.1): a person's signature, taken only
 * in the main checkout of the lot's repository and from a person; the case's hashes read in the lot's worktree, a
 * `person` line appended to the lot store and the entry written into the worktree's lot file.
 */
async function writePersonAccept(params: {
	cwd: string
	testCase: string
	reason: string
	by: string
	lot: string
	now: Date
}): Promise<CommandResult> {
	const { cwd, by, now } = params
	const required = requireLot({ argument: params.lot, cwd, mode: 'write' })
	if ('exitCode' in required) return required
	const lotFolder = required.lot
	const route = acceptSignerRouteOf({
		by,
		cwd,
		lotFolder,
		testCase: params.testCase,
		reason: params.reason,
	})
	if (route !== undefined) return resultOf({ exitCode: 2, lines: [route] })
	const refusal = signerRefusalOf({ form: 'accept', by, cwd, lotFolder, verb: LOT_ACCEPT_VERB })
	if (refusal !== undefined) return resultOf({ exitCode: 2, lines: [refusal] })
	const worktree = readIdentity({ lotFolder })?.worktree
	const packageRoot = packageRootOf(cwd)
	const top = workTreeHolding({ from: cwd })
	if (typeof worktree !== 'string' || packageRoot === undefined || top === undefined)
		return resultOf({
			exitCode: 2,
			lines: [
				fillMessage({ template: ACCEPT_EVIDENCE_NONE.noRun, values: { case: params.testCase } }),
			],
		})
	const packagePath = relative(realPathOf(top), realPathOf(packageRoot))
	const root = packagePath === '' ? worktree : join(worktree, packagePath)
	const read = readLotDeclarationToWrite({ cwd: root })
	if ('exitCode' in read) return read
	// the case's file as it is before the listing: the line records it, and is written only while it is still the one
	const caseFile = splitCaseId(params.testCase).file
	const fileBefore = caseFileHashOf({ root, file: caseFile })
	const listing = await readCaseHashes({ root })
	if ('failure' in listing)
		return resultOf({
			exitCode: 1,
			lines: [
				fillMessage({
					template: LOT_ACCEPT_LISTING_FAILURE,
					values: { failure: listing.failure },
				}),
			],
		})
	const moved = caseFileMovedRefusalOf({ root, file: caseFile, before: fileBefore })
	if (moved !== undefined) return lotFailureExit({ lines: [moved], json: false })
	const named = oneNamedInChange({ root, written: params.testCase, listing })
	if ('refusal' in named) return resultOf({ exitCode: 2, lines: [named.refusal] })
	const label = caseLabel(named.testCase)
	const redRefusal = personAcceptRedRefusalOf({
		root,
		lotFolder,
		testCase: named.testCase,
		caseHash: named.caseHash,
		entry: params.testCase,
		by,
	})
	if (redRefusal !== undefined) return resultOf({ exitCode: 2, lines: [redRefusal] })
	const written = writeDeclared({ read, verb: 'accept', words: [label, params.reason], lotFolder })
	if (written.exitCode !== 0) return written
	appendAcceptLine({
		lotFolder,
		line: {
			kind: 'accept',
			package: packagePath,
			case: label,
			caseHash: named.caseHash,
			fileHash: fileBefore,
			evidence: 'person',
			reason: params.reason,
			at: now.toISOString(),
			by,
		},
	})
	return written
}

/**
 * Why a person accept of a case with a red receipt is refused before anything is written (RA), with the case's route;
 * undefined for a case with no red receipt. A person accept never counts for such a case: the evidence reader's first
 * check is the same `lastRedReceiptOf`. The route, first match, read from the case's receipts after its last red (ledger
 * order) against its hash now: a proof that counts by the readers' rule (a green, or a revised receipt the lot file
 * still declares) is `proven`; a red at this version `redHere`; a revised case passing on the base too
 * `passesOnBaseAfterRed`; any other edit `editedSince`. A ledger or a lot file that cannot be read reads as empty.
 */
function personAcceptRedRefusalOf(params: {
	root: string
	lotFolder: string
	testCase: TestCaseId
	caseHash: string
	/** The case as the person wrote it. */
	entry: string
	by: string
}): string | undefined {
	const { root, lotFolder, testCase, caseHash } = params
	const ledger = readLedgerOrEmpty(root)
	const retired = readRetiredReds({ lotFolder, package: readPackagePrefix({ root }) })
	const lastRed = lastRedReceiptOf({ ledger, testCase, retired })
	if (lastRed === undefined) return undefined
	const receipts = receiptsOf({ ledger, testCase })
	const afterRed = receipts.slice(receipts.lastIndexOf(lastRed) + 1)
	const revisions = readRevisions({ root, lotFolder })
	const counting = new Set<TddReceipt>(
		countingReceipts({
			ledger,
			testCase,
			acceptances: [],
			revisions: 'failure' in revisions ? [] : verifiedEntriesOf(revisions),
			retired,
		}).counting,
	)
	const proof = afterRed
		.filter(
			(receipt) =>
				counting.has(receipt) &&
				receipt.caseHash === caseHash &&
				(receipt.kind === 'green' || receipt.kind === 'revised'),
		)
		.at(-1)
	const key: keyof typeof PERSON_ACCEPT_RED_REFUSALS =
		proof !== undefined
			? 'proven'
			: lastRed.caseHash === caseHash
				? 'redHere'
				: afterRed.some(
							(receipt) =>
								receipt.caseHash === caseHash &&
								receipt.kind === 'refused' &&
								(receipt.reason === PASSES_ON_BASE_TOO_AFTER_RED ||
									receipt.reason === PASSES_ON_BASE_TOO_AFTER_RED_PRIOR),
					  )
					? 'passesOnBaseAfterRed'
					: 'editedSince'
	return fillMessage({
		template: PERSON_ACCEPT_RED_REFUSALS[key],
		values: {
			who: params.by,
			case: shellWord(params.entry),
			file: shellWord(testCase.file),
			root: shellWord(root),
			lot: shellWord(basename(lotFolder)),
			at: lastRed.at,
			provenAt: proof?.at ?? '',
		},
	})
}

/**
 * The lot whose own worktree holds `cwd` and the start time of its running `test-writer` station (design LEH-SKW A2);
 * else the refusal: outside a lot's own worktree or in a simulated lot (no stations), or the route the lot's state
 * takes to that station (`testStationRouteOf`).
 */
function runningTestWriterOf(params: {
	cwd: string
}): { lotFolder: string; start: string } | CommandResult {
	const { cwd } = params
	const lotFolder = ownLotFolderOf({ cwd })
	const named = lotFolder ?? lotWorkplaceOf({ cwd }) ?? lotNamingWorkTreeOf({ cwd })
	const identity = named === undefined ? undefined : readIdentity({ lotFolder: named })
	const workplace = identity === undefined ? undefined : workplaceOf(identity)
	const worktreeRefusal = resultOf({
		exitCode: 2,
		lines: [
			workplace === undefined
				? LOT_REVISED_REFUSALS.noLot
				: fillMessage({
						template: LOT_REVISED_REFUSALS.worktree,
						values: { path: realPathOf(workplace) },
					}),
		],
	})
	if (lotFolder === undefined) return worktreeRefusal
	const input = readLotStateInput({ lotFolder, registry: registryOfLotFolder(lotFolder) })
	// a simulated lot has no stations; a damaged one reads no state
	if (input === undefined || input.identity.simulated) return worktreeRefusal
	const route = testStationRouteOf({ lotFolder, input })
	if (route.kind === 'running') return { lotFolder, start: route.start }
	return resultOf({
		exitCode: 2,
		lines: [revisedRouteRefusalOf({ lot: basename(lotFolder), route })],
	})
}

/** The line of `lot revised` on a lot whose test-writer station does not run: what its state takes. */
function revisedRouteRefusalOf(params: {
	lot: string
	route: Exclude<TestStationRoute, { kind: 'running' }>
}): string {
	const { lot, route } = params
	if (route.kind === 'start')
		return fillMessage({
			template: LOT_REVISED_REFUSALS.station,
			values: { lot, running: route.station ?? NO_RUNNING_STATION },
		})
	if (route.kind === 'reopen')
		return fillMessage({
			template: LOT_REVISED_REFUSALS.reopen,
			values: { lot, waits: stationEndedFirstOf(route.station) },
		})
	if (route.kind === 'fresh')
		return fillMessage({
			template: LOT_REVISED_REFUSALS.fresh,
			values: {
				lot,
				from: route.carries ? fillMessage({ template: LOT_REVISED_FROM, values: { lot } }) : '',
			},
		})
	if (route.kind === 'closed')
		return fillMessage({
			template: LOT_REVISED_REFUSALS.closed,
			values: { lot, state: route.state },
		})
	const answers = route.questions
		.map((question) => answerNextOf({ name: lot, question }))
		.join(ANSWERS_SEPARATOR)
	const { answered } = route
	const start =
		answered.kind === 'running'
			? ''
			: fillMessage({
					template: LOT_REVISED_ANSWERED_STARTS[answered.kind],
					values: { lot, waits: stationEndedFirstOf(answered.station) },
				})
	return fillMessage({ template: LOT_REVISED_REFUSALS.answer, values: { lot, answers, start } })
}

/** The words before a start while `station` must end first; empty when none runs. */
function stationEndedFirstOf(station: string | undefined): string {
	return station === undefined
		? ''
		: fillMessage({ template: STATION_ENDED_FIRST, values: { station } })
}

/**
 * The lot of the store of `cwd` whose identity names the work tree holding `cwd` as its workplace (`workplaceOf`),
 * whatever that work tree's name (a refusal names that lot's worktree); undefined for none.
 */
function lotNamingWorkTreeOf(params: { cwd: string }): string | undefined {
	const workTree = workTreeHolding({ from: params.cwd })
	const store = workTree === undefined ? undefined : locateStore({ from: workTree })?.store
	if (workTree === undefined || store === undefined) return undefined
	const own = realPathOf(workTree)
	const holder = listLotIdentities({ store }).find(function namesWorkTree(entry) {
		const workplace = workplaceOf(entry.identity)
		return workplace !== undefined && realPathOf(workplace) === own
	})
	return holder === undefined ? undefined : join(store, holder.name)
}

/** Where a lot's tests are changed: its worktree; a simulated lot, which has none, works in its repository. */
function workplaceOf(identity: LotIdentity): string | undefined {
	if (typeof identity.worktree === 'string') return identity.worktree
	return identity.simulated ? identity.repository : undefined
}

/**
 * `lot accept|revised <case> <reason>`, `lot gone <file> <reason>`, `lot moved <from> <to> <reason>`, `lot mutation <mode>`,
 * `lot exempt <reason>`, the words already checked: the entry written (an entry of the same case, file or `to` replaced
 * in place), or the key set. The lot file is read again under the lot's record lock and only this entry is changed,
 * so a line another writer wrote since the verb began (a person's accept) is kept.
 */
function writeDeclared(params: {
	read: LotDeclarationToWrite
	verb: string
	words: string[]
	/** The lot's folder, where the verb has found it; else the one the worktree's own lot names. */
	lotFolder?: string
}): CommandResult {
	const { verb, words } = params
	return changeLotFile({
		read: params.read,
		lotFolder: params.lotFolder,
		change: function enterDeclared(declaration) {
			return {
				declaration: declaredWith({ declaration, verb, words }),
				lines: [fillMessage({ template: LOT_WRITTEN_LINE, values: { path: params.read.path } })],
			}
		},
	})
}

/** `declaration` with the entry or key one declaring verb sets; the input is never changed. */
function declaredWith(params: {
	declaration: Record<string, unknown>
	verb: string
	words: string[]
}): Record<string, unknown> {
	const { declaration, verb, words } = params
	if (verb === 'accept' || verb === 'revised') {
		const [testCase, reason] = words
		const entries = Array.isArray(declaration[verb]) ? (declaration[verb] as LotCaseEntry[]) : []
		const known = entries.some((entry) => entry.case === testCase)
		return {
			...declaration,
			[verb]: known
				? entries.map((entry) => (entry.case === testCase ? { case: testCase, reason } : entry))
				: [...entries, { case: testCase, reason }],
		}
	}
	if (verb === 'gone') {
		const [file, reason] = words
		const entries = Array.isArray(declaration.gone) ? (declaration.gone as LotGoneEntry[]) : []
		const known = entries.some((entry) => entry.file === file)
		return {
			...declaration,
			gone: known
				? entries.map((entry) => (entry.file === file ? { file, reason } : entry))
				: [...entries, { file, reason }],
		}
	}
	if (verb === 'moved') {
		const [from, to, reason] = words
		const entries = Array.isArray(declaration.moved) ? (declaration.moved as LotMovedEntry[]) : []
		const known = entries.some((entry) => entry.from === from && entry.to === to)
		return {
			...declaration,
			moved: known
				? entries.map((entry) =>
						entry.from === from && entry.to === to ? { from, to, reason } : entry,
					)
				: [...entries, { from, to, reason }],
		}
	}
	if (verb === 'mutation') return { ...declaration, mutation: words[0] }
	return { ...declaration, tdd: `exempt: ${words[0]}` }
}

/**
 * Applies one change to the lot file under the lot's record lock: the file is read again there, the change is
 * computed from what it holds now and written whole. A file that cannot be read, a change that refuses and a lock
 * not taken in time write nothing and answer exit 1 with the line.
 */
function changeLotFile(params: {
	read: LotDeclarationToWrite
	lotFolder?: string
	change: (declaration: Record<string, unknown>) => DeclarationChange
}): CommandResult {
	const { path } = params.read
	let lines: string[] = []
	const outcome = updateRecord({
		path,
		lockFolder: lockFolderOf({
			lotFolder: params.lotFolder,
			worktree: params.read.root,
			record: path,
		}),
		update: function updateLotFile(text) {
			const read = declarationOfText({ path, text })
			if ('refuse' in read) return read
			const changed = params.change(read.declaration)
			if ('refuse' in changed) return changed
			lines = changed.lines
			return { text: `${JSON.stringify(changed.declaration, null, '\t')}\n` }
		},
	})
	if ('refused' in outcome) return resultOf({ exitCode: 1, lines: [outcome.refused] })
	return resultOf({ exitCode: 0, lines })
}

/**
 * The lot declaration of the package at or above `cwd` as a verb rewrites it: its path and what it holds (empty when
 * absent), or the refusal of a missing package, a file that is not JSON or holds no object.
 */
function readLotDeclarationToWrite(params: { cwd: string }): LotDeclarationToWrite | CommandResult {
	const root = packageRootOf(params.cwd)
	if (!root)
		return resultOf({ exitCode: 1, lines: [`lot: no package.json at or above ${params.cwd}`] })
	const path = join(root, LOT_FILE)
	const read = declarationOfText({
		path,
		text: existsSync(path) ? readFileSync(path, 'utf8') : undefined,
	})
	if ('refuse' in read) return resultOf({ exitCode: 1, lines: [read.refuse] })
	return { root, path, declaration: read.declaration }
}

/** The declaration a lot file's text holds (empty when the file is absent), or the line of why it holds none. */
function declarationOfText(params: { path: string; text: string | undefined }): DeclarationOfText {
	const { path } = params
	let read: unknown = {}
	if (params.text !== undefined)
		try {
			read = JSON.parse(params.text)
		} catch (error) {
			return {
				refuse: fillMessage({
					template: LOT_DECLARATION_LINES.notJson,
					values: { path, reason: (error as Error).message },
				}),
			}
		}
	if (typeof read !== 'object' || read === null || Array.isArray(read))
		return {
			refuse: fillMessage({
				template: LOT_DECLARATION_LINES.noObject,
				values: { path, found: JSON.stringify(read) },
			}),
		}
	return { declaration: read as Record<string, unknown> }
}

/**
 * `lot <list> --remove <entry>`: every entry of `list` written exactly as `words` (an `accept` or `revised` entry by
 * its case, a `gone` one by its file, a `moved` one by its from and to) dropped, the list left out once empty; refused
 * naming the list's closest entries when it holds no such entry, nothing written. The entry is looked up in the file
 * as the lock holds it.
 */
function removeEntry(params: {
	read: LotDeclarationToWrite
	list: RemovableList
	words: string[]
	lotFolder?: string
}): CommandResult {
	const { list, words } = params
	return changeLotFile({
		read: params.read,
		lotFolder: params.lotFolder,
		change: function dropEntry(declaration) {
			return declarationWithout({ declaration, list, words, path: params.read.path })
		},
	})
}

/** The change one `--remove` makes to `declaration`: the entries named dropped, or the refusal when none is. */
function declarationWithout(params: {
	declaration: Record<string, unknown>
	list: RemovableList
	words: string[]
	path: string
}): DeclarationChange {
	const { list, declaration, path } = params
	// shown joined by a space; compared word by word, so a space inside a path never spells another entry
	const entry = params.words.join(' ')
	const entries: unknown[] = Array.isArray(declaration[list]) ? declaration[list] : []
	const names = entries.map((item) => namesOfEntry({ item, list }))
	/** The entry at `position` is written exactly as the words. */
	function isNamed(position: number): boolean {
		const named = names[position]
		return named !== undefined && named.every((word, index) => word === params.words[index])
	}
	const index = names.findIndex((_, position) => isNamed(position))
	if (index === -1) {
		const closest = closestNames({
			name: entry,
			candidates: names.flatMap((named) => (named === undefined ? [] : [named.join(' ')])),
			limit: LOT_REMOVE_CLOSEST_LIMIT,
		})
		return {
			refuse: LOT_REMOVE_LINES.absent
				.replace('{list}', list)
				.replace('{entry}', () => JSON.stringify(entry))
				.replace('{closest}', () =>
					closest.length === 0
						? ''
						: LOT_REMOVE_LINES.closest.replace('{entries}', () =>
								closest.map((name) => JSON.stringify(name)).join(', '),
							),
				),
		}
	}
	const removed = entries[index] as { reason?: unknown }
	const reason =
		typeof removed.reason === 'string'
			? LOT_REMOVE_LINES.reason.replace('{reason}', () => String(removed.reason))
			: ''
	// a copy written twice by hand goes too: none of it keeps exempting
	const kept = entries.filter((_, position) => !isNamed(position))
	const { [list]: _dropped, ...others } = declaration
	return {
		// a list that keeps entries stays where it sat in the file: only an emptied list leaves
		declaration: kept.length === 0 ? others : { ...declaration, [list]: kept },
		lines: [
			LOT_REMOVE_LINES.removed
				.replace('{path}', () => path)
				.replace('{list}', list)
				.replace('{entry}', () => entry)
				.replace('{reason}', () => reason),
		],
	}
}

/**
 * What an entry of `list` names (`LOT_REMOVE_KEYS`, in order): its case, its file, or a move's from and to; undefined
 * for a malformed one.
 */
function namesOfEntry(params: { item: unknown; list: RemovableList }): string[] | undefined {
	const { item } = params
	if (typeof item !== 'object' || item === null) return undefined
	const values = LOT_REMOVE_KEYS[params.list].map((key) => (item as Record<string, unknown>)[key])
	return values.every((value): value is string => typeof value === 'string') ? values : undefined
}

/** Why `lot mutation <mode>` refuses its words: no mode, a mode it does not know, or a reason after it. */
function refuseMutationWords(words: readonly string[]): string | undefined {
	const modes = MUTATION_MODES.join(' | ')
	if (words.length === 0) return `mutation needs a mode: mutation <${modes}>`
	if (!MUTATION_MODES.some((mode) => mode === words[0]))
		return `mutation takes one of ${MUTATION_MODES.join(', ')}, not ${JSON.stringify(words[0])}`
	if (words.length > 1)
		return `mutation takes no reason: lot mutation <${modes}>, nothing after the mode`
	return undefined
}

/**
 * `lot risk <id|folder> ...`: the folder word resolved (mode `write` for `--effort`, `read` otherwise), an id that names
 * no lot nor folder refused as `no lot <id>`, then `runLotRisk` on the words.
 */
function runRiskVerb(params: { cwd: string; words: string[]; now?: Date }): CommandResult {
	const { cwd, words } = params
	const mode: ResolveMode = words.includes(LOT_RISK_EFFORT_OPTION) ? 'write' : 'read'
	const valueOptions = LOT_RISK_VALUE_OPTIONS
	const resolved = resolveFolderWord({ cwd, words, mode, valueOptions })
	if ('exitCode' in resolved) return resolved
	const position = firstPositionalIndex({ words, valueOptions })
	let resolvedWords = resolved.words
	if (position !== undefined && !isFolder(resolvedWords[position])) {
		const required = requireLot({ argument: words[position], cwd, mode })
		if ('exitCode' in required) return required
		resolvedWords = resolvedWords.map((word, index) => (index === position ? required.lot : word))
	}
	const result = runLotRisk({ cwd, argv: resolvedWords, typed: words, now: params.now })
	if (resolved.note === undefined) return result
	return { ...result, output: textOf([resolved.note, ...linesOf(result.output)]) }
}

/** A review rounds' verb run by today's implementation, or undefined for any other verb. */
function runReviewRoundVerb(params: {
	cwd: string
	verb: string | undefined
	words: string[]
	now?: Date
}): CommandResult | undefined {
	const { cwd } = params
	const form = formOfLotVerb(params.verb)
	if (!form) return undefined
	const resolved = resolveFolderWord({
		cwd,
		words: params.words,
		mode: form.command === 'record' ? 'write' : 'read',
	})
	if ('exitCode' in resolved) return resolved
	const result = runResolvedVerb({ form, cwd, words: resolved.words, now: params.now })
	if (resolved.note === undefined) return result
	return { ...result, output: textOf([resolved.note, ...linesOf(result.output)]) }
}

/** A review rounds' verb run on its words, the folder word already resolved. */
function runResolvedVerb(params: {
	form: DeclaredRenamedForm
	cwd: string
	words: string[]
	now?: Date
}): CommandResult {
	const { form, cwd, words } = params
	if (form.command === 'record')
		return runRecordVerb({ verb: form.lotVerb, cwd, argv: words, now: params.now })
	if (form.command === 'review')
		return runDelta({ cwd, argv: words, now: params.now ?? new Date() })
	return runRecap({ cwd, argv: words })
}

/**
 * The words with the folder word (the first positional one) replaced by the folder its `<id|folder>` names: the lot
 * folder of an id, else the folder as given; with the note of a folder that won over a lot of the same id, or the
 * refusal of an ambiguous index. Words without a folder word are left to the verb's own usage.
 */
function resolveFolderWord(params: {
	cwd: string
	words: string[]
	mode: ResolveMode
	/** The options of the verb followed by a value, without the dashes; the review rounds' ones when left out. */
	valueOptions?: readonly string[]
}): { words: string[]; note?: string } | CommandResult {
	const { words } = params
	const position = firstPositionalIndex({ words, valueOptions: params.valueOptions })
	if (position === undefined) return { words }
	const resolved = resolveLot({ argument: words[position], cwd: params.cwd, mode: params.mode })
	if ('exitCode' in resolved) return { exitCode: resolved.exitCode, output: resolved.output }
	const folder = 'lot' in resolved ? resolved.lot : resolved.folder
	const replaced = words.map((word, index) => (index === position ? folder : word))
	return 'note' in resolved && resolved.note !== undefined
		? { words: replaced, note: resolved.note }
		: { words: replaced }
}

/**
 * Where the first word that is no option nor an option's value stands, as the review rounds' verbs read them (or the
 * verb whose `valueOptions` are given).
 */
function firstPositionalIndex(params: {
	words: readonly string[]
	valueOptions?: readonly string[]
}): number | undefined {
	const { words } = params
	const valueOptions = params.valueOptions ?? REVIEW_ROUND_VALUE_OPTIONS
	for (let index = 0; index < words.length; index++) {
		const word = words[index]
		if (word === '--') return index + 1 < words.length ? index + 1 : undefined
		if (!word.startsWith('--')) return index
		if (valueOptions.includes(word.slice(2))) index++
	}
	return undefined
}
