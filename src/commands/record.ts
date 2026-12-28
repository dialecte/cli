import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { resultOf } from '../lib/command-result.ts'
import { errorTextOf } from '../lib/error-reason.ts'
import { removeMadeFolders } from '../lib/handover/clone-lot-tree.ts'
import { readsAsNotALotGoAhead } from '../lib/handover/store-lot-guard.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { appendDecision } from '../lib/review-rounds/decisions-file.ts'
import { dayOf } from '../lib/review-rounds/decisions-table.ts'
import {
	appendFinding,
	parseDecision,
	replaceStateCell,
	updateReviewFile,
} from '../lib/review-rounds/findings-ledger.ts'
import { findLedgerTable } from '../lib/review-rounds/ledger-table.ts'
import { forbiddenWordRefusal, isOneLine } from '../lib/review-rounds/option-checks.ts'
import { refreshReviewRecord } from '../lib/review-rounds/review-record.ts'
import { recordVerbOfWord, verbPrefix } from '../lib/review-rounds/review-round-verbs.ts'
import {
	BEYOND_CAP_DECISION,
	BEYOND_CAP_FLAG,
	CAP_REFUSALS,
	CHOICE_LINES,
	CHOICE_OPTIONS,
	CHOICE_NOT_A_LOT_REFUSAL,
	CHOICE_REFUSALS,
	DECIDE_FIXED_DECISION,
	DECIDE_LINES,
	DECIDE_REFUSALS,
	DECIDE_UNSIGNED_REFUSAL,
	DECISIONS_FILE,
	FINDING_LINES,
	FINDING_REFUSALS,
	LEDGER_FILE,
	LEDGER_HOLDS_NONE,
	LINE_BREAK_PATTERN,
	CHOICE_USAGE,
	DECIDE_OPTIONS,
	DECIDE_USAGE,
	FINDING_OPTIONS,
	FINDING_USAGE,
	RISK_RAISED_LINE,
	RISK_RAISED_REASON,
	SEVERITY_SPELLINGS,
	SNAPSHOT_LINES,
	SNAPSHOT_OPTIONS,
	SNAPSHOT_REFUSALS,
	SNAPSHOT_USAGE,
} from '../lib/review-rounds/review-rounds.constants.ts'
import { parseRound, readArguments } from '../lib/review-rounds/round-arguments.ts'
import {
	beyondCapRefusal,
	fixedRoundRefusal,
	hasGoAheadRow,
	roundRefusal,
} from '../lib/review-rounds/round-cap.ts'
import { snapshotRefusal, takeSnapshot } from '../lib/review-rounds/snapshot-round.ts'
import { handoverFolderRefusal, readWorktreeState } from '../lib/review-rounds/worktree-state.ts'
import { appendDerivedRiskLine, tryDeriveLotRiskClass } from '../lib/risk/derive-lot-risk-class.ts'
import { riskReasonText } from '../lib/risk/risk-reason.ts'
import { isEffortBelow, riskCapOf } from '../lib/risk/risk-records.ts'
import { recordStandard } from '../lib/standard/record-standard.ts'
import { lotFolderOf } from '../lib/store/lot-folder.ts'
import { lotTreeOf } from '../lib/store/lot-tree.ts'
import { takeRunLock } from '../lib/store/run-lock.ts'
import { runningEditRefusal } from '../lib/store/running-edit-refusal.ts'
import { placeholderRefusalOf, signerRefusalOf } from '../lib/store/signer-rules.ts'
import { STATION_CHECK_LINES } from '../lib/store/station-check.constants.ts'
import { snapshotTreeRefusal } from '../lib/store/station-kind-refusal.ts'
import { readsAsGoAhead } from '../lib/store/station-records.ts'

/**
 * The verbs of a lot's review rounds that write in its hand-over folder, run by `dialecte lot`:
 * `lot finding <id|folder> --round <n> --severity <blocking|should-fix|nit> --at <file:line> <finding>`,
 * `lot decide <id|folder> <finding> <state...>`, `lot snapshot <id|folder> --round <n> [--beyond-cap --by <who>
 * --reason <text>]`: the findings ledger and the per-round snapshots, a round above the cap only with its go-ahead
 * row in `decisions.md`; `lot choice <id|folder> --by <who> <decision>`: a decision made outside the ledger, in
 * its `decisions.md`; `lot standard <id|folder> consulted <note> | not-consulted <reason>`: the standard check.
 * `runRecordVerb` runs one by its `lot` verb; `runRecord` takes it under the old word the table of the renamed
 * forms gives it.
 */
import type { RiskLineEffort } from '../factory/json-schema/generated/risk-line.schema.generated.ts'
import type { RecordVerb } from '../lib/command-map/command-map.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { RoundArguments, SnapshotGoAhead } from '../lib/review-rounds/review-rounds.types.ts'
import type { RiskCap, RiskDerivation } from '../lib/risk/risk.types.ts'
import type { TemporaryFileSeam } from '../lib/store/store.types.ts'

/** A review rounds' verb under its old word (`runRecord({ argv: [<old word>, ...] })`). */
export function runRecord(params: { cwd: string; argv: string[]; now?: Date }): CommandResult {
	const [word, ...argv] = params.argv
	const verb = recordVerbOfWord(word)
	if (!verb) return { exitCode: 2, output: renderLotUsage() }
	return runRecordVerb({ verb, cwd: params.cwd, argv, now: params.now })
}

/** A review rounds' verb that writes in the hand-over folder, by its `lot` verb. */
export function runRecordVerb(params: {
	verb: RecordVerb
	cwd: string
	argv: string[]
	now?: Date
	/** Called once the written file's temporary file is written and before it replaces the file. */
	afterTemporaryWritten?: TemporaryFileSeam
}): CommandResult {
	const { verb, cwd, argv, now, afterTemporaryWritten } = params
	try {
		if (verb === 'choice') return recordChoice({ cwd, argv, now, afterTemporaryWritten })
		if (verb === 'finding') return recordFinding({ cwd, argv, afterTemporaryWritten })
		if (verb === 'decide') return recordDecision({ cwd, argv, now, afterTemporaryWritten })
		if (verb === 'snapshot') return recordSnapshot({ cwd, argv, now, afterTemporaryWritten })
		return recordStandard({ cwd, argv, now, afterTemporaryWritten })
	} catch (error) {
		return answerOf({ exitCode: 1, line: `${verbPrefix(verb)}: ${(error as Error).message}` })
	}
}

/** A success: its line, then the warning of a `review.jsonl` not written, when there is one. */
function linesOf(params: { line: string; warning: string | undefined }): CommandResult {
	return resultOf({
		exitCode: 0,
		lines: params.warning === undefined ? [params.line] : [params.line, params.warning],
	})
}

/** A result of one line. */
function answerOf(params: { exitCode: number; line: string }): CommandResult {
	return resultOf({ exitCode: params.exitCode, lines: [params.line] })
}

function recordChoice(params: {
	cwd: string
	argv: string[]
	now?: Date
	afterTemporaryWritten?: TemporaryFileSeam
}): CommandResult {
	const read = readArguments({ argv: params.argv, valueOptions: CHOICE_OPTIONS })
	if (typeof read === 'string') return answerOf({ exitCode: 2, line: `${CHOICE_USAGE} (${read})` })
	const [folderWord, decision] = read.words
	const by = read.values.get('by') ?? ''
	if (read.words.length !== 2 || !by.trim() || !decision?.trim())
		return answerOf({ exitCode: 2, line: CHOICE_USAGE })
	if (LINE_BREAK_PATTERN.test(by) || LINE_BREAK_PATTERN.test(decision))
		return answerOf({
			exitCode: 2,
			line: fillMessage({ template: CHOICE_REFUSALS.notOneLine, values: { usage: CHOICE_USAGE } }),
		})
	const signerRefusal = signerRefusalOf({ form: 'choice', verb: verbPrefix('choice'), by })
	if (signerRefusal !== undefined) return answerOf({ exitCode: 2, line: signerRefusal })
	const wordRefusal = forbiddenWordRefusal({
		root: params.cwd,
		verb: 'choice',
		options: [{ option: '--by', text: by }],
	})
	if (wordRefusal) return answerOf({ exitCode: 2, line: wordRefusal })
	const folder = resolve(params.cwd, folderWord)
	const refusal = handoverFolderRefusal(folder)
	if (refusal) return answerOf({ exitCode: 1, line: `${verbPrefix('choice')}: ${refusal}` })
	// one reader of go-ahead rows, one writer: lot snapshot --beyond-cap (LEH-SKW A4); judged as the reader reads it
	if (readsAsGoAhead(decision))
		return answerOf({
			exitCode: 2,
			line: fillMessage({ template: CAP_REFUSALS.choiceGoAhead, values: { folder } }),
		})
	// likewise the not-a-lot row, which `handover run --not-a-lot` alone writes (SGN-1)
	if (readsAsNotALotGoAhead(decision))
		return answerOf({ exitCode: 2, line: CHOICE_NOT_A_LOT_REFUSAL })
	mkdirSync(folder, { recursive: true })
	const path = join(folder, DECISIONS_FILE)
	appendDecision({
		path,
		title: basename(folder),
		decision,
		by,
		when: dayOf(params.now ?? new Date()),
		afterTemporaryWritten: params.afterTemporaryWritten,
	})
	return answerOf({
		exitCode: 0,
		line: fillMessage({
			template: CHOICE_LINES.written,
			values: { verb: verbPrefix('choice'), by, path },
		}),
	})
}

function recordFinding(params: {
	cwd: string
	argv: string[]
	afterTemporaryWritten?: TemporaryFileSeam
}): CommandResult {
	const read = readArguments({ argv: params.argv, valueOptions: FINDING_OPTIONS })
	if (typeof read === 'string') return answerOf({ exitCode: 2, line: `${FINDING_USAGE} (${read})` })
	const usage = answerOf({ exitCode: 2, line: FINDING_USAGE })
	const { words, values } = read
	const round = parseRound(values.get('round'))
	const severityWord = values.get('severity') ?? ''
	const severity = Object.hasOwn(SEVERITY_SPELLINGS, severityWord)
		? SEVERITY_SPELLINGS[severityWord]
		: undefined
	const at = values.get('at') ?? ''
	const finding = words[1] ?? ''
	if (words.length !== 2 || round === undefined || severity === undefined) return usage
	if (!finding || !at || LINE_BREAK_PATTERN.test(finding) || LINE_BREAK_PATTERN.test(at))
		return answerOf({
			exitCode: 2,
			line: fillMessage({
				template: FINDING_REFUSALS.notOneLine,
				values: { usage: FINDING_USAGE },
			}),
		})
	const folder = resolve(params.cwd, words[0])
	const refusal = handoverFolderRefusal(folder)
	if (refusal) return answerOf({ exitCode: 1, line: `${verbPrefix('finding')}: ${refusal}` })
	const roundLine = roundRefusal({ folder, station: 'finding', round })
	if (roundLine) return answerOf({ exitCode: 2, line: roundLine })
	mkdirSync(folder, { recursive: true })
	const ledger = join(folder, LEDGER_FILE)
	const id = appendFinding({
		path: ledger,
		title: basename(folder),
		round,
		severity,
		at,
		finding,
		afterTemporaryWritten: params.afterTemporaryWritten,
	})
	return linesOf({
		line: fillMessage({
			template: FINDING_LINES.open,
			values: { verb: verbPrefix('finding'), id, path: ledger },
		}),
		warning: refreshReviewRecord({ folder }),
	})
}

function recordDecision(params: {
	cwd: string
	argv: string[]
	now?: Date
	afterTemporaryWritten?: TemporaryFileSeam
}): CommandResult {
	const read = readArguments({ argv: params.argv, valueOptions: DECIDE_OPTIONS })
	if (typeof read === 'string') return answerOf({ exitCode: 2, line: `${DECIDE_USAGE} (${read})` })
	const [folderWord, id, ...stateWords] = read.words
	if (!folderWord || !id || stateWords.length === 0)
		return answerOf({ exitCode: 2, line: DECIDE_USAGE })
	const decision = parseDecision(stateWords)
	if (typeof decision === 'string')
		return answerOf({ exitCode: 2, line: `${verbPrefix('decide')}: ${decision}` })
	const by = read.values.get('by')
	const usageLine = decideByUsageLine({ by, round: decision.fixedRound })
	if (usageLine !== undefined) return answerOf({ exitCode: 2, line: usageLine })
	const folder = resolve(params.cwd, folderWord)
	const refusal = handoverFolderRefusal(folder)
	if (refusal) return answerOf({ exitCode: 1, line: `${verbPrefix('decide')}: ${refusal}` })
	const signerRefusal = fixedSignerRefusal({ folder, cwd: params.cwd, argv: params.argv, by })
	if (signerRefusal !== undefined) return answerOf({ exitCode: 2, line: signerRefusal })
	const ledger = join(folder, LEDGER_FILE)
	if (!existsSync(ledger))
		return answerOf({
			exitCode: 1,
			line: fillMessage({
				template: DECIDE_REFUSALS.noLedger,
				values: { verb: verbPrefix('decide'), ledger },
			}),
		})
	const lines = readFileSync(ledger, 'utf8').split('\n')
	const rows = findLedgerTable(lines)?.rows ?? []
	const row = rows.find((candidate) => candidate.id === id)
	if (!row) return answerOf({ exitCode: 1, line: unknownIdLineOf({ ledgerLines: lines, id }) })
	if (
		decision.fixedRound !== undefined &&
		row.round !== undefined &&
		decision.fixedRound <= row.round
	)
		return answerOf({
			exitCode: 2,
			line: fillMessage({
				template: DECIDE_REFUSALS.raisedRound,
				values: { verb: verbPrefix('decide'), id, round: String(row.round) },
			}),
		})
	const fixedLine =
		decision.fixedRound === undefined
			? undefined
			: fixedRoundRefusal({ folder, round: decision.fixedRound })
	if (fixedLine) return answerOf({ exitCode: 2, line: fixedLine })
	// the signer's row first: a ledger write that fails leaves a row without its cell, never a fixed without its signer
	if (by !== undefined && decision.fixedRound !== undefined)
		appendFixedDecision({ folder, id, round: decision.fixedRound, by, now: params.now })
	const unchanged = updateReviewFile({
		path: ledger,
		afterTemporaryWritten: params.afterTemporaryWritten,
		change: function setState(text) {
			const current = text.split('\n')
			const held = findLedgerTable(current)?.rows.find((candidate) => candidate.id === id)
			if (!held) return { refuse: unknownIdLineOf({ ledgerLines: current, id }) }
			current[held.line] = replaceStateCell({ line: current[held.line], written: decision.written })
			return { text: current.join('\n') }
		},
	})
	if (unchanged !== undefined) return answerOf({ exitCode: 1, line: unchanged })
	return linesOf({
		line: fillMessage({
			template: DECIDE_LINES.written,
			values: { verb: verbPrefix('decide'), id, written: decision.written, path: ledger },
		}),
		warning: refreshReviewRecord({ folder }),
	})
}

/** The usage line of a `--by` that does not fit the decision: `fixed` needs one line of it, the others take none. */
function decideByUsageLine(params: {
	by: string | undefined
	round: number | undefined
}): string | undefined {
	const { by, round } = params
	if (round !== undefined) return isOneLine(by) ? undefined : DECIDE_USAGE
	if (by === undefined) return undefined
	return fillMessage({
		template: DECIDE_UNSIGNED_REFUSAL,
		values: { verb: verbPrefix('decide') },
	})
}

/**
 * The refusal of a `fixed`'s `--by` (SGN-1 D3b): a person or the orchestrator; in no store lot the cwd's forbidden words
 * apply. Undefined without a signer.
 */
function fixedSignerRefusal(params: {
	folder: string
	cwd: string
	argv: readonly string[]
	by: string | undefined
}): string | undefined {
	const { cwd, by } = params
	if (by === undefined) return undefined
	const lotFolder = lotFolderOf({ folder: params.folder })
	return signerRefusalOf({
		form: 'decide.fixed',
		verb: verbPrefix('decide'),
		by,
		cwd,
		root: cwd,
		lotFolder,
		line: { words: ['lot', 'decide', ...params.argv], cwd, lotFolder },
	})
}

/** Appends the row naming who signed a `fixed` to the folder's `decisions.md`. */
function appendFixedDecision(params: {
	folder: string
	id: string
	round: number
	by: string
	now?: Date
}): void {
	const { folder, id, round, by } = params
	appendDecision({
		path: join(folder, DECISIONS_FILE),
		title: basename(folder),
		decision: fillMessage({
			template: DECIDE_FIXED_DECISION,
			values: { id, round: String(round) },
		}),
		by,
		when: dayOf(params.now ?? new Date()),
	})
}

/** The refusal of a decision whose id the ledger's rows do not hold, naming the ids they hold. */
function unknownIdLineOf(params: { ledgerLines: string[]; id: string }): string {
	const rows = findLedgerTable(params.ledgerLines)?.rows ?? []
	return fillMessage({
		template: DECIDE_REFUSALS.unknownId,
		values: {
			verb: verbPrefix('decide'),
			id: params.id,
			known: rows.map((known) => known.id).join(', ') || LEDGER_HOLDS_NONE,
		},
	})
}

function recordSnapshot(params: {
	cwd: string
	argv: string[]
	now?: Date
	afterTemporaryWritten?: TemporaryFileSeam
}): CommandResult {
	const read = readArguments({
		argv: params.argv,
		valueOptions: SNAPSHOT_OPTIONS,
		flags: [BEYOND_CAP_FLAG],
	})
	if (typeof read === 'string')
		return answerOf({ exitCode: 2, line: `${SNAPSHOT_USAGE} (${read})` })
	const round = parseRound(read.values.get('round'))
	const goAhead = goAheadOf(read)
	if (read.words.length !== 1 || round === undefined || goAhead === 'usage')
		return answerOf({ exitCode: 2, line: SNAPSHOT_USAGE })
	const folder = resolve(params.cwd, read.words[0])
	// a store lot's own worktree from anywhere, else the cwd's: the snapshot and a later delta read the same tree
	const tree = lotTreeOf({ folder, cwd: params.cwd })
	if (tree === undefined)
		return answerOf({
			exitCode: 1,
			line: fillMessage({
				template: SNAPSHOT_REFUSALS.noWorkTree,
				values: { verb: verbPrefix('snapshot'), cwd: params.cwd },
			}),
		})
	if ('refusal' in tree)
		return answerOf({ exitCode: 1, line: `${verbPrefix('snapshot')}: ${tree.refusal}` })
	const { root } = tree
	const folderRefusal = handoverFolderRefusal(folder)
	if (folderRefusal)
		return answerOf({ exitCode: 1, line: `${verbPrefix('snapshot')}: ${folderRefusal}` })
	// a snapshot holds the run lock of its lot (a hand-over folder of no lot: the folder itself) before it reads the tree;
	// the folder is made first, since a hand-over folder of no lot holds the lock file itself; a refused call then
	// removes what it made (D30)
	const firstMade = mkdirSync(folder, { recursive: true })
	const lockFolder = lotFolderOf({ folder }) ?? folder
	const lock = takeRunLock({ lockFolder, name: basename(lockFolder) })
	if ('refused' in lock) return answerOf({ exitCode: 1, line: lock.refused })
	try {
		return recordSnapshotHeld({ ...params, root, folder, round, goAhead, lockFolder })
	} finally {
		lock.release()
		// only the levels this call made (`firstMade` the highest), deepest first, each while empty
		if (firstMade !== undefined) removeMadeFolders({ firstMade, folder })
	}
}

/** The rest of a snapshot, run under the run lock of `lockFolder`. */
function recordSnapshotHeld(params: {
	cwd: string
	now?: Date
	afterTemporaryWritten?: TemporaryFileSeam
	root: string
	folder: string
	round: number
	goAhead: SnapshotGoAhead | undefined
	lockFolder: string
}): CommandResult {
	const { root, folder, round, goAhead } = params
	const state = readWorktreeState(root)
	const refusal = snapshotRefusal({ root, folder, round, state })
	if (refusal) return answerOf({ exitCode: 1, line: `${verbPrefix('snapshot')}: ${refusal}` })
	const runningLine = runningEditRefusal({ folder, verb: verbPrefix('snapshot') })
	if (runningLine) return answerOf({ exitCode: 2, line: runningLine })
	const treeAnswer = treeBooksAnswerOf({ folder, root, round })
	if ('exit' in treeAnswer) return treeAnswer.exit
	const now = params.now ?? new Date()
	// derived before the cap check, appended only once every refusal is passed: a raised class raises the cap of this
	// call (D7), a refused call writes nothing (D30)
	const { derivation, warning } = tryDeriveLotRiskClass({ folder, cwd: params.cwd })
	const riskCap = riskCapOf({ folder, derivedNow: derivation?.class })
	const { cap, effort } = riskCap
	const capRefusal = roundCapRefusal({ folder, round, riskCap, goAhead })
	if (capRefusal) return answerOf({ exitCode: 2, line: capRefusal })
	const signerRefusal = goAheadSignerRefusal({ folder, cwd: params.cwd, goAhead })
	if (signerRefusal) return answerOf({ exitCode: 2, line: signerRefusal })
	const wordRefusal = goAheadWordRefusal({ root, goAhead })
	if (wordRefusal) return answerOf({ exitCode: 2, line: wordRefusal })
	if (derivation !== undefined) appendDerivedRiskLine({ folder, derivation, now, from: 'snapshot' })
	if (goAhead) {
		writeGoAhead({
			folder,
			round,
			cap,
			goAhead,
			now,
			afterTemporaryWritten: params.afterTemporaryWritten,
		})
	}
	const taken = takeSnapshot({ root, folder, round, state, at: now, lockFolder: params.lockFolder })
	const raised = raisedLineOf({ derivation, effort, cap })
	return resultOf({
		exitCode: 0,
		lines: [
			fillMessage({
				template: SNAPSHOT_LINES.taken,
				values: {
					verb: verbPrefix('snapshot'),
					round: String(round),
					copied: String(taken.copied),
					deleted: String(taken.deleted),
					base: taken.base.slice(0, 12),
					folder,
				},
			}),
			...(treeAnswer.unchecked === undefined
				? []
				: [
						fillMessage({
							template: STATION_CHECK_LINES.uncheckedTree,
							values: { verb: verbPrefix('snapshot'), reason: treeAnswer.unchecked },
						}),
					]),
			...(raised === undefined ? [] : [raised]),
			...(warning === undefined ? [] : [warning]),
		],
	})
}

/**
 * The answer of a snapshot the tree books refuse (exit 2), or of one whose drift read failed (exit 1, the thrown line
 * behind the verb); else the snapshot goes on, with why the files changed since the last end were not checked, if so.
 */
function treeBooksAnswerOf(params: {
	folder: string
	root: string
	round: number
}): { exit: CommandResult } | { unchecked?: string } {
	try {
		const check = snapshotTreeRefusal({ ...params, verb: verbPrefix('snapshot') })
		if (check.kind === 'edited' || check.kind === 'unread')
			return { exit: resultOf({ exitCode: 2, lines: check.lines }) }
		return check.kind === 'unchecked' ? { unchecked: check.reason } : {}
	} catch (error) {
		const line = `${verbPrefix('snapshot')}: ${errorTextOf(error)}`
		return { exit: answerOf({ exitCode: 1, line }) }
	}
}

/**
 * The `!` line of a snapshot whose class derived now is above the effort's: the class, its first reason and the cap
 * (33L1 D7); undefined when nothing was derived, no effort is recorded or the class is not above it.
 */
function raisedLineOf(params: {
	derivation: RiskDerivation | undefined
	effort: RiskLineEffort | undefined
	cap: number
}): string | undefined {
	const { derivation, effort } = params
	if (derivation === undefined || effort === undefined) return undefined
	if (!isEffortBelow({ effort, riskClass: derivation.class })) return undefined
	const [first] = derivation.reasons
	return fillMessage({
		template: RISK_RAISED_LINE,
		values: {
			class: derivation.class,
			reason:
				first === undefined
					? ''
					: fillMessage({
							template: RISK_RAISED_REASON,
							values: { reason: riskReasonText(first) },
						}),
			cap: String(params.cap),
		},
	})
}

/**
 * The go-ahead of `lot snapshot` for a round above the cap: `--beyond-cap` with `--by` and `--reason`, each one
 * non-empty line; undefined when none of the three is given; `usage` for any other mix (33L1 D17).
 */
function goAheadOf(read: RoundArguments): SnapshotGoAhead | undefined | 'usage' {
	const by = read.values.get('by')
	const reason = read.values.get('reason')
	if (!read.flags.has(BEYOND_CAP_FLAG))
		return by === undefined && reason === undefined ? undefined : 'usage'
	if (!isOneLine(by) || !isOneLine(reason)) return 'usage'
	return { by, reason }
}

/**
 * Why round `round` cannot be taken at the cap `cap`: above it without the go-ahead given nor a go-ahead row of the
 * round standing in `decisions.md` (the retry after a crash between the row and the snapshot, R1-3), or within it
 * with one; undefined when it can.
 */
function roundCapRefusal(params: {
	folder: string
	round: number
	riskCap: RiskCap
	goAhead: SnapshotGoAhead | undefined
}): string | undefined {
	const { round, riskCap } = params
	const { cap } = riskCap
	if (!params.goAhead) {
		const beyond = beyondCapRefusal({
			verb: verbPrefix('snapshot'),
			folder: params.folder,
			round,
			riskCap,
		})
		if (beyond) return beyond
	}
	if (round <= cap && params.goAhead)
		return fillMessage({
			template: CAP_REFUSALS.withinCap,
			values: { round: String(round), cap: String(cap) },
		})
	return undefined
}

/**
 * The refusal of a go-ahead's `--by` in a store lot's folder: a person's, from the lot's main checkout (LEH-SKW A4,
 * `signerRefusalOf`); no store lot keeps the placeholder and word checks alone (D2). Undefined without a go-ahead.
 */
function goAheadSignerRefusal(params: {
	folder: string
	cwd: string
	goAhead: SnapshotGoAhead | undefined
}): string | undefined {
	const by = params.goAhead?.by
	if (by === undefined) return undefined
	const lotFolder = lotFolderOf({ folder: params.folder })
	if (lotFolder === undefined) return placeholderRefusalOf({ verb: 'snapshot', by })
	return signerRefusalOf({ form: 'beyond-cap', verb: 'snapshot', by, cwd: params.cwd, lotFolder })
}

/** The refusal of a go-ahead whose `--by` or `--reason` holds a forbidden word; undefined without a go-ahead. */
function goAheadWordRefusal(params: {
	root: string
	goAhead: SnapshotGoAhead | undefined
}): string | undefined {
	const { goAhead } = params
	if (goAhead === undefined) return undefined
	return forbiddenWordRefusal({
		root: params.root,
		verb: 'snapshot',
		options: [
			{ option: '--by', text: goAhead.by },
			{ option: '--reason', text: goAhead.reason },
		],
	})
}

/**
 * Appends the go-ahead row `round <n> beyond the cap of <cap>: <reason>` to the folder's `decisions.md`, unless a
 * row of that round stands already (a retry after a crash between the row and the snapshot, 33L1 D22.3).
 */
function writeGoAhead(params: {
	folder: string
	round: number
	cap: number
	goAhead: SnapshotGoAhead
	now: Date
	afterTemporaryWritten?: TemporaryFileSeam
}): void {
	const { folder, round } = params
	if (hasGoAheadRow({ folder, round })) return
	appendDecision({
		path: join(folder, DECISIONS_FILE),
		title: basename(folder),
		decision: fillMessage({
			template: BEYOND_CAP_DECISION,
			values: { round: String(round), cap: String(params.cap), reason: params.goAhead.reason },
		}),
		by: params.goAhead.by,
		when: dayOf(params.now),
		afterTemporaryWritten: params.afterTemporaryWritten,
	})
}
