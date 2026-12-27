/**
 * `dialecte plan next | check | mark`: what can start now in a plan's lot block, whether the block is valid, a
 * person's mark on a person entry (33N). Reads files only (no network, no git process except the probe of a lot
 * whose hand-over was committed outside its folder and not closed yet); the one `vm_stat` of the machine reading
 * lives behind its seam; `plan mark` appends one line to the state folder.
 */
import { statSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { COMMAND_MAP } from '../lib/command-map/command-map.constants.ts'
import { resultOf } from '../lib/command-result.ts'
import { readMachineLoad } from '../lib/heavy/machine-load.ts'
import { entryStates } from '../lib/plan/entry-state.ts'
import { findLandedCommits } from '../lib/plan/landed-commit.ts'
import { readPlanBlock } from '../lib/plan/plan-block.ts'
import { readPlanHeavy } from '../lib/plan/plan-heavy.ts'
import { appendPlanMark, readPlanMarks } from '../lib/plan/plan-marks.ts'
import {
	LINE_BREAK_PATTERN,
	PLAN_JSON_INDENT,
	PLAN_MARKS_SEGMENTS,
} from '../lib/plan/plan.constants.ts'
import { proposePlan } from '../lib/plan/propose.ts'
import { landedLotsOf, readPlanFacts } from '../lib/plan/read-plan-facts.ts'
import { renderPlanNext } from '../lib/plan/render-plan-next.ts'
import { jsonOf, printOut } from '../lib/print/print.ts'
import { readArguments } from '../lib/review-rounds/round-arguments.ts'
import { workTreeTopOf } from '../lib/review-rounds/worktree-state.ts'
import { signerRefusalOf } from '../lib/store/signer-rules.ts'
import { stateFolder } from '../lib/store/state-folder.ts'
import {
	PLAN_CHECK_FLAGS,
	PLAN_COMMAND_NAME,
	PLAN_EXIT,
	PLAN_MARK_OPTIONS,
	PLAN_MARK_STATES,
	PLAN_NEXT_FLAGS,
	PLAN_VERBS,
} from './plan.constants.ts'

import type { CommandResult } from '../lib/command-result.types.ts'
import type { PlanBlock, PlanEntry, PlanFault } from '../lib/plan/plan-block.types.ts'
import type { LandedCommit, PlanMarkState } from '../lib/plan/plan.types.ts'
import type { RoundArguments } from '../lib/review-rounds/review-rounds.types.ts'
import type { SignerLine } from '../lib/store/signer-policy.types.ts'
import type { StateFolderLocation } from '../lib/store/store.types.ts'
import type { PlanSeams, RunPlanParams } from './plan.types.ts'

/** Runs `dialecte plan` in the current folder: an answer (exit 0 or 1) on stdout, a refusal (exit 2) on stderr. */
export async function run(argv: string[]): Promise<void> {
	const result = runPlan({ cwd: process.cwd(), argv })
	printOut({
		stream: result.exitCode === PLAN_EXIT.refused ? 'stderr' : 'stdout',
		text: result.output,
	})
	if (result.exitCode !== PLAN_EXIT.answered) process.exit(result.exitCode)
}

/**
 * `plan next <plan.md> [--json] [--all]`, `plan check <plan.md> [--json]`, `plan mark <plan.md> <id> done|superseded
 * --by <who> [--reason <text>]`: exit 0 answered (next: a lot or fix can start), 1 no lot can start, 2 usage, no block or
 * an invalid one, a repository that is not a git checkout, a mark refused.
 */
export function runPlan(params: RunPlanParams): CommandResult {
	const [verb, ...rest] = params.argv
	if (verb === PLAN_VERBS.next) return runNext({ ...params, argv: rest })
	if (verb === PLAN_VERBS.check) return runCheck({ ...params, argv: rest })
	if (verb === PLAN_VERBS.mark) return runMark({ ...params, argv: rest })
	return usageOf({ problem: verb === undefined ? 'a verb is needed' : `unknown verb ${verb}` })
}

/** `plan next`: the states, the proposals and the heavy advice of the plan's block. */
function runNext(params: RunPlanParams): CommandResult {
	const read = readArguments({ argv: params.argv, valueOptions: [], flags: PLAN_NEXT_FLAGS })
	if (typeof read === 'string') return usageOf({ problem: `next: ${read}` })
	if (read.words.length !== 1) return usageOf({ problem: 'next takes one plan file' })
	const plan = read.words[0]
	const json = read.flags.has('json')
	const loaded = loadBlock({ cwd: params.cwd, plan, verb: PLAN_VERBS.next, json })
	if ('refusal' in loaded) return loaded.refusal
	const seams: PlanSeams = params.seams ?? {}
	const { block, planPath } = loaded
	const facts = readPlanFacts({ block, planPath, stateLocation: seams.state })
	const states = entryStates({ block, facts })
	const machine = seams.machine ?? readMachineLoad()
	const heavy = readPlanHeavy({
		block,
		facts,
		states,
		machine,
		location: seams.state,
		check: seams.check,
	})
	return renderPlanNext({
		report: {
			plan,
			planPath,
			block,
			states,
			proposals: proposePlan({ block, facts, states, heavy }),
			heavy,
			machine,
			now: seams.now ?? new Date(),
			all: read.flags.has('all'),
			landed: landedLotsOf({ facts }),
		},
		json,
	})
}

/** `plan check`: one line when the block is valid, every fault otherwise. */
function runCheck(params: RunPlanParams): CommandResult {
	const read = readArguments({ argv: params.argv, valueOptions: [], flags: PLAN_CHECK_FLAGS })
	if (typeof read === 'string') return usageOf({ problem: `check: ${read}` })
	if (read.words.length !== 1) return usageOf({ problem: 'check takes one plan file' })
	const plan = read.words[0]
	const json = read.flags.has('json')
	const loaded = loadBlock({ cwd: params.cwd, plan, verb: PLAN_VERBS.check, json })
	if ('refusal' in loaded) return loaded.refusal
	const { block } = loaded
	const repositories = Object.keys(block.repositories)
	if (json)
		return {
			exitCode: PLAN_EXIT.answered,
			output: jsonOf({ plan, valid: true, faults: [] }, PLAN_JSON_INDENT),
		}
	return resultOf({
		exitCode: PLAN_EXIT.answered,
		lines: [
			`${PLAN_COMMAND_NAME} check: ${plan} - valid (${String(block.lots.length)} entries, repositories ${repositories.join(', ')})`,
		],
	})
}

/**
 * `plan mark <plan.md> <id> done --by <who> [--reason <text>]` for a person entry, once; `--landed <sha> --reason
 * <text>` for a lot or fix entry landed outside the lot store (the commit held by origin's base branch of one of its
 * repositories; an entry its records already say done takes none); `superseded --reason <text> [--replaced-by
 * <id>...]` for an entry of any kind other entries replaced (an entry its records already say done takes none).
 */
function runMark(params: RunPlanParams): CommandResult {
	const read = readArguments({
		argv: params.argv,
		valueOptions: [PLAN_MARK_OPTIONS.by, PLAN_MARK_OPTIONS.reason],
		repeatable: [PLAN_MARK_OPTIONS.landed, PLAN_MARK_OPTIONS.replacedBy],
	})
	if (typeof read === 'string') return usageOf({ problem: `mark: ${read}` })
	const [plan, id, state] = read.words
	if (read.words.length !== 3 || !isMarkState(state))
		return usageOf({
			problem: `mark takes a plan file, an id and ${PLAN_MARK_STATES.done} or ${PLAN_MARK_STATES.superseded}`,
		})
	const line = { words: ['plan', PLAN_VERBS.mark, ...params.argv], cwd: params.cwd }
	const optionRefusal = markOptionFaultOf({ read, state, line })
	if (optionRefusal !== undefined) return refusalOf({ lines: [optionRefusal] })
	const loaded = loadBlock({ cwd: params.cwd, plan, verb: PLAN_VERBS.mark, json: false })
	if ('refusal' in loaded) return loaded.refusal
	const entry = loaded.block.lots.find((candidate) => candidate.id === id)
	if (entry === undefined)
		return refusalOf({ lines: [`${PLAN_COMMAND_NAME} mark: no entry ${id} in ${plan}`] })
	const kindFault =
		state === PLAN_MARK_STATES.superseded
			? replacedByFaultOf({
					id,
					plan,
					block: loaded.block,
					replacedBy: read.lists.get(PLAN_MARK_OPTIONS.replacedBy) ?? [],
				})
			: markKindFaultOf({
					id,
					kind: entry.kind,
					landed: read.lists.get(PLAN_MARK_OPTIONS.landed),
					read,
				})
	if (kindFault !== undefined)
		return refusalOf({ lines: [`${PLAN_COMMAND_NAME} mark: ${kindFault}`] })
	return recordMarkOf({ ...loaded, entry, state, read, seams: params.seams })
}

/**
 * Records a checked mark once: answered without writing when the entry is marked already or its records say it done
 * (a `--landed` or `superseded` mark), refused when a landed commit is not found or the marks file cannot be written.
 */
function recordMarkOf(params: {
	block: PlanBlock
	planPath: string
	entry: PlanEntry
	state: PlanMarkState
	read: RoundArguments
	seams: PlanSeams | undefined
}): CommandResult {
	const { block, planPath, entry, state, read } = params
	const { id } = entry
	const location = params.seams?.state
	const by = read.values.get(PLAN_MARK_OPTIONS.by) as string
	const landedGiven = read.lists.get(PLAN_MARK_OPTIONS.landed)
	const replacedBy = read.lists.get(PLAN_MARK_OPTIONS.replacedBy) ?? []
	const recorded = readPlanMarks({ planPath, location }).find((mark) => mark.id === id)
	if (recorded !== undefined)
		return resultOf({
			exitCode: PLAN_EXIT.answered,
			lines: [`${PLAN_COMMAND_NAME} mark: ${id} ${recorded.state} - already recorded`],
		})
	const landed =
		landedGiven === undefined
			? undefined
			: landedOfEntry({ block, planPath, entry, given: landedGiven, location })
	if (landed !== undefined && 'refusal' in landed) return landed.refusal
	const doneByRecords =
		(landed !== undefined && 'done' in landed) ||
		(state === PLAN_MARK_STATES.superseded && isDoneByRecords({ block, planPath, entry, location }))
	if (doneByRecords)
		return resultOf({
			exitCode: PLAN_EXIT.answered,
			lines: [`${PLAN_COMMAND_NAME} mark: ${id} is already done by its records - nothing recorded`],
		})
	const landedCommits = landed === undefined || 'done' in landed ? undefined : landed
	try {
		appendPlanMark({
			planPath,
			id,
			state,
			by,
			reason: read.values.get(PLAN_MARK_OPTIONS.reason),
			landed: landedCommits,
			...(state === PLAN_MARK_STATES.superseded && { replacedBy: [...replacedBy] }),
			location,
			now: params.seams?.now,
		})
	} catch (error) {
		return refusalOf({
			lines: [
				`${PLAN_COMMAND_NAME} mark: the marks file under ${join(stateFolder(location), ...PLAN_MARKS_SEGMENTS)} cannot be written: ${(error as Error).message}`,
			],
		})
	}
	return resultOf({
		exitCode: PLAN_EXIT.answered,
		lines: [
			`${PLAN_COMMAND_NAME} mark: ${id} ${state} - recorded (${recordedDetailsOf({ by, landed: landedCommits, replacedBy })})`,
		],
	})
}

/** What a recorded mark names: `by <who>`, then the landed commits or the replacing entries. */
function recordedDetailsOf(params: {
	by: string
	landed: readonly LandedCommit[] | undefined
	replacedBy: readonly string[]
}): string {
	const { landed, replacedBy } = params
	return [
		`by ${params.by}`,
		...(landed === undefined ? [] : [`landed as ${landed.map(landedText).join(', ')}`]),
		...(replacedBy.length === 0 ? [] : [`replaced by ${replacedBy.join(', ')}`]),
	].join(', ')
}

/** Whether the word is a state `plan mark` records. */
function isMarkState(word: string | undefined): word is PlanMarkState {
	return word === PLAN_MARK_STATES.done || word === PLAN_MARK_STATES.superseded
}

/** Why the replacing entries are refused: one the block does not hold, or the entry itself. */
function replacedByFaultOf(params: {
	id: string
	plan: string
	block: PlanBlock
	replacedBy: readonly string[]
}): string | undefined {
	const { id, block } = params
	for (const replacing of params.replacedBy) {
		if (replacing === id) return `--replaced-by ${id}: an entry cannot replace itself`
		if (!block.lots.some((candidate) => candidate.id === replacing))
			return `--replaced-by ${replacing}: no entry ${replacing} in ${params.plan}`
	}
	return undefined
}

/** Whether the entry's own records already say it is done. */
function isDoneByRecords(params: {
	block: PlanBlock
	planPath: string
	entry: PlanEntry
	location: StateFolderLocation | undefined
}): boolean {
	const { block, entry } = params
	const facts = readPlanFacts({ block, planPath: params.planPath, stateLocation: params.location })
	return entryStates({ block, facts }).entries.some(
		(status) => status.id === entry.id && status.state === 'done',
	)
}

/**
 * Why the entry takes no such mark: a person entry takes no `--landed`; a lot or fix entry takes only `--landed` with a
 * `--reason` (its state comes from its records otherwise).
 */
function markKindFaultOf(params: {
	id: string
	kind: string
	landed: readonly string[] | undefined
	read: RoundArguments
}): string | undefined {
	const { id, kind } = params
	if (kind === 'person')
		return params.landed === undefined
			? undefined
			: `${id} is a person entry; --landed is for a lot or fix entry`
	if (kind !== 'lot' && kind !== 'fix')
		return `${id} is a ${kind} entry; only a person entry takes a mark, a lot or fix entry --landed (its state comes from its records)`
	if (params.landed === undefined)
		return `${id} is a ${kind} entry; it takes --landed <sha> --reason <text> (a plain mark is a person entry's)`
	if (params.read.values.get(PLAN_MARK_OPTIONS.reason) === undefined)
		return '--landed needs --reason <text> (why the entry landed outside the lot store)'
	return undefined
}

/**
 * The landed commit of a lot or fix entry: done already by its records (nothing to record), the commit origin's base
 * branch holds in one of its repositories, or the refusal naming why none does.
 */
function landedOfEntry(params: {
	block: PlanBlock
	planPath: string
	entry: PlanEntry
	given: readonly string[]
	location: StateFolderLocation | undefined
}): LandedCommit[] | { done: true } | { refusal: CommandResult } {
	const { block, entry } = params
	if (isDoneByRecords(params)) return { done: true }
	const found = findLandedCommits({
		given: params.given,
		scope: entry.scope,
		repositories: block.repositories,
	})
	if ('refusal' in found)
		return {
			refusal: refusalOf({
				lines: [`${PLAN_COMMAND_NAME} mark: ${entry.id} not marked: ${found.refusal}`],
			}),
		}
	return found
}

/**
 * The refusal of the options: what is wrong with their text (`markTextFaultOf`), else a `--by` that may not sign a mark
 * (`signerRefusalOf`: a lot session, a station, a placeholder or a forbidden word).
 */
function markOptionFaultOf(params: {
	read: RoundArguments
	state: PlanMarkState
	line: SignerLine
}): string | undefined {
	const { read, line } = params
	const textFault = markTextFaultOf(params)
	if (textFault !== undefined) return `${PLAN_COMMAND_NAME} mark: ${textFault}`
	return signerRefusalOf({
		form: 'plan.mark',
		verb: `${PLAN_COMMAND_NAME} mark`,
		by: read.values.get(PLAN_MARK_OPTIONS.by) as string,
		root: workTreeTopOf(line.cwd) ?? line.cwd,
		line,
	})
}

/**
 * What is wrong with the options: `--by` given, not empty, one line; `--reason` one line; `superseded` needs
 * `--reason` and takes no `--landed`; `--replaced-by` only with `superseded`.
 */
function markTextFaultOf(params: {
	read: RoundArguments
	state: PlanMarkState
}): string | undefined {
	const { read } = params
	const by = read.values.get(PLAN_MARK_OPTIONS.by)
	if (by === undefined || by.trim() === '') return '--by <who> is needed (not empty)'
	if (LINE_BREAK_PATTERN.test(by)) return '--by must be one line'
	const reason = read.values.get(PLAN_MARK_OPTIONS.reason)
	if (reason !== undefined && LINE_BREAK_PATTERN.test(reason)) return '--reason must be one line'
	if (params.state === PLAN_MARK_STATES.done)
		return read.lists.has(PLAN_MARK_OPTIONS.replacedBy)
			? '--replaced-by is for superseded (an entry other entries replaced)'
			: undefined
	if (read.lists.has(PLAN_MARK_OPTIONS.landed))
		return '--landed is not for superseded (a superseded entry landed nowhere: mark it done --landed instead)'
	if (reason === undefined || reason.trim() === '')
		return 'superseded needs --reason <text> (why other entries replaced it)'
	return undefined
}

/** The plan's block and its absolute path, or the refusal: no plan file, no block, an invalid one. */
function loadBlock(params: {
	cwd: string
	plan: string
	verb: string
	json: boolean
}): { block: PlanBlock; planPath: string } | { refusal: CommandResult } {
	const planPath = resolve(params.cwd, params.plan)
	if (!isFile({ path: planPath }))
		return {
			refusal: faultsOf({
				...params,
				faults: [{ at: 'plan', detail: `${params.plan}: no such plan file` }],
			}),
		}
	const read = readPlanBlock({ planPath })
	if ('faults' in read) return { refusal: faultsOf({ ...params, faults: read.faults }) }
	return { block: read.block, planPath }
}

/** The refusal of a block: every fault, as text or as `{ plan, valid: false, faults }`; exit 2. */
function faultsOf(params: {
	plan: string
	verb: string
	json: boolean
	faults: PlanFault[]
}): CommandResult {
	const { plan, faults } = params
	if (params.json)
		return {
			exitCode: PLAN_EXIT.refused,
			output: jsonOf({ plan, valid: false, faults }, PLAN_JSON_INDENT),
		}
	return refusalOf({
		lines: [
			`${PLAN_COMMAND_NAME} ${params.verb}: ${plan} - ${String(faults.length)} fault${faults.length === 1 ? '' : 's'}`,
			...faults.map((fault) => `  ${fault.at}: ${fault.detail}`),
		],
	})
}

/** The usage of `plan` with what was wrong; exit 2. */
function usageOf(params: { problem: string }): CommandResult {
	return refusalOf({
		lines: [
			`${PLAN_COMMAND_NAME}: ${params.problem}`,
			'usage:',
			...COMMAND_MAP.plan.usage.map((line) => `  ${line}`),
		],
	})
}

/** A refusal of `lines` (one entry per printed line, each escaped once), exit 2. */
function refusalOf(params: { lines: readonly string[] }): CommandResult {
	return resultOf({ exitCode: PLAN_EXIT.refused, lines: params.lines })
}

/** Whether the path is a file. */
function isFile(params: { path: string }): boolean {
	try {
		return statSync(params.path).isFile()
	} catch {
		return false
	}
}

/** One landed commit as the recorded line names it: `<commit> in <repository>`. */
function landedText(landed: LandedCommit): string {
	return `${landed.commit} in ${landed.repository}`
}
