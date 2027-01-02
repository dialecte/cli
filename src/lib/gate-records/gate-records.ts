/**
 * The gate and rules records in the worktree's git folder: what `dialecte gate` and `dialecte rules` write
 * after a run, what `handover run` writes after a commit's hook, and what the hand-over card reads back.
 */
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { readGit } from '../git.ts'
import { runningJudge } from '../judge/running-judge.ts'
import { replaceWhole } from '../store/publish.ts'
import { TDD_STEP } from '../tdd/tdd.constants.ts'
import { hasGateSeq } from './check-records.ts'
import { storeCheckRecord } from './check-store.ts'
import {
	GATE_RECORD_FILE,
	GATE_RECORD_MODES,
	HOOK_RECORD_MODE,
	REHEARSAL_ORIGIN,
	RELEASE_RECORD_MODE,
	RULES_RECORD_FILE,
	UNRECORDED_STEPS,
} from './gate-records.constants.ts'
import { nextGateSeq } from './gate-sequence.ts'
import { computeStateHash, hashStateTree } from './state-hash.ts'

import type { StepResult } from '../gate/gate.types.ts'
import type { AllowedCounts } from '../rules/allow-comments.types.ts'
import type { CaseStatus, DuplicateCaseId, JudgedCase } from '../tdd/tdd.types.ts'
import type {
	CheckKey,
	DraftedGateRecord,
	GateRecord,
	GateRecordDraft,
	GateRecordMode,
	GateRecordPaths,
	RecordedStep,
	RecordOrigin,
	RulesRecord,
	StepOrigin,
} from './gate-records.types.ts'
import type { HeldGateSequence } from './gate-sequence.types.ts'

/** Where git keeps `name` for the worktree `root` is in (its own git folder in a linked worktree). */
function recordPathOf(params: { root: string; name: string }): string {
	const path = readGit({ root: params.root, args: ['rev-parse', '--git-path', params.name] })
	return resolve(params.root, path.trim())
}

function gateRecordName(mode: GateRecordMode): string {
	return GATE_RECORD_FILE.replace('{mode}', mode)
}

/**
 * The record file of every gate record mode of the worktree `root` is in, resolved with one git process: read before
 * any hold.
 */
export function gateRecordPathsOf(root: string): GateRecordPaths {
	const output = readGit({
		root,
		args: [
			'rev-parse',
			...GATE_RECORD_MODES.flatMap((mode) => ['--git-path', gateRecordName(mode)]),
		],
	})
	const lines = output.trim().split('\n')
	return Object.fromEntries(
		GATE_RECORD_MODES.map((mode, index) => [mode, resolve(root, lines[index].trim())]),
	) as GateRecordPaths
}

/**
 * The one reader of a gate record file: the record, or undefined when the file is missing, does not parse or carries
 * no gate sequence number (`hasGateSeq`).
 */
export function readGateRecordFile(path: string): GateRecord | undefined {
	if (!existsSync(path)) return undefined
	try {
		const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'))
		return hasGateSeq(parsed) ? (parsed as GateRecord) : undefined
	} catch {
		return undefined
	}
}

/**
 * A record of the worktree's git folder named `name`, parsed; undefined when none or not JSON. Not for gate records
 * (`readGateRecordFile`).
 *
 * @intent read one record of the worktree's git folder
 * @internal
 */
export function readRecord<Parsed>(params: { root: string; name: string }): Parsed | undefined {
	const path = recordPathOf(params)
	if (!existsSync(path)) return undefined
	try {
		return JSON.parse(readFileSync(path, 'utf8')) as Parsed
	} catch {
		return undefined
	}
}

/**
 * Writes `record` whole as the record `name` of the worktree's git folder: the rules and quality records, never a
 * gate record (`writeGateRecord`). The record names the running judge.
 *
 * @intent write one record of the worktree's git folder
 * @internal
 */
export function writeRecord(params: { root: string; name: string; record: object }): void {
	const record = { ...params.record, judge: runningJudge() }
	replaceWhole({ path: recordPathOf(params), text: `${JSON.stringify(record, null, 2)}\n` })
}

/** HEAD as a full sha. */
function readHead(root: string): string {
	return readGit({ root, args: ['rev-parse', 'HEAD'] }).trim()
}

/**
 * Drafts the record of a gate run (or a `dialecte contrib` run) that reached its steps, before the sequence hold: the
 * tdd step and the configured ones, in run order, with the key of what it checked. A run refused at the hygiene is
 * drafted as nothing. A run whose configured steps ran goes to the store once written; a run answered from a record
 * (`reused`) and a run stopped at its tdd step do not: they checked nothing of the tree.
 */
export function draftGateRecord(params: {
	root: string
	mode: Exclude<GateRecordMode, 'hook'>
	results: StepResult[]
	/**
	 * What the run checked; absent for a run that checked no tree, and for one that checked a tree whose linked
	 * dependency moved while its steps ran (the record is then not stored).
	 */
	key?: CheckKey
	/** The tree a run without a key checked: the record's state hash is of it. */
	checkedTree?: string
	/** The run the record was answered from: its time, HEAD and number. */
	reused?: RecordOrigin
	/** The gate base the run resolved for its scoped steps; absent without one. */
	base?: GateRecord['base']
	/** How long the machine slept during the run, when it did (`sleptMsOf`): kept on the record. */
	sleptMs?: number
	/** What each configured step ran as (`hashGateStep`), by step name: kept on the record's steps. */
	stepHashes?: ReadonlyMap<string, string>
	/** The steps another run's record answered, by step name: the run that really ran each, kept on its step. */
	stepOrigins?: ReadonlyMap<string, StepOrigin>
}): DraftedGateRecord | undefined {
	const refused = params.results.some(
		(result) => UNRECORDED_STEPS.includes(result.step.name) && result.status === 'failed',
	)
	if (refused) return undefined
	const draft: GateRecordDraft = {
		mode: params.mode,
		at: new Date().toISOString(),
		head: readHead(params.root),
		stateHash: stateHashOf({ root: params.root, tree: params.key?.tree ?? params.checkedTree }),
		steps: params.results
			.filter((result) => !UNRECORDED_STEPS.includes(result.step.name))
			.map((result) =>
				recordedStepOf({
					result,
					stepHash: params.stepHashes?.get(result.step.name),
					origin: params.stepOrigins?.get(result.step.name),
				}),
			),
		...(params.key && { key: params.key }),
		...(params.reused && { reused: params.reused }),
		...(params.base && { base: params.base }),
		...(params.sleptMs !== undefined && { sleptMs: params.sleptMs }),
	}
	const tddFailed = params.results.some(
		(result) => result.step.name === TDD_STEP.name && result.status === 'failed',
	)
	return { draft, stored: Boolean(params.key) && !params.reused && !tddFailed }
}

/**
 * Writes a drafted gate record under the held sequence: numbered with the sequence's next number, naming the running
 * judge, marked as a
 * rehearsal's when the held store is another repository's, written whole at its mode's record file, then stored when
 * `stored`. Answers the record written.
 */
export function writeGateRecord(params: {
	held: HeldGateSequence
	paths: GateRecordPaths
	draft: GateRecordDraft
	stored: boolean
}): GateRecord {
	const { held, draft } = params
	const record: GateRecord = {
		...draft,
		seq: nextGateSeq(held),
		judge: runningJudge(),
		...(held.store.rehearsal && { origin: REHEARSAL_ORIGIN }),
	}
	replaceWhole({ path: params.paths[draft.mode], text: `${JSON.stringify(record, null, 2)}\n` })
	if (params.stored) storeCheckRecord({ held, record })
	return record
}

/** The state hash a gate record holds: of the tree the run checked, else of the tree now. */
function stateHashOf(params: { root: string; tree: string | undefined }): string {
	return params.tree ? hashStateTree(params.tree) : computeStateHash(params.root)
}

function recordedStepOf(params: {
	result: StepResult
	stepHash?: string
	origin?: StepOrigin
}): RecordedStep {
	const { result, stepHash, origin } = params
	return {
		name: result.step.name,
		status: result.status,
		counts: result.counts,
		...(result.note && { note: result.note }),
		...(result.reason && { reason: result.reason }),
		...(result.unwired && { unwired: true as const }),
		...(result.optedOut !== undefined && { optedOut: result.optedOut }),
		...(result.cases && { cases: result.cases }),
		...(result.moved?.length && { moved: result.moved }),
		...(result.duplicates?.length && { duplicates: result.duplicates }),
		...(result.selection && { selection: result.selection }),
		...(result.failing && { failing: result.failing }),
		...(result.failingKeys && { failingKeys: result.failingKeys }),
		...(result.failingCases && { failingCases: result.failingCases }),
		...(result.testStep && { testStep: true as const }),
		...(result.selects && { selects: result.selects }),
		...(result.skipsFiles && { skipsFiles: result.skipsFiles }),
		...(result.projects && { projects: result.projects }),
		...(result.ranFiles && { ranFiles: result.ranFiles }),
		...(result.step.heavy === true && { heavy: true as const }),
		...(stepHash && { stepHash }),
		...(origin && { reused: origin }),
	}
}

/**
 * Drafts a commit's hook as a gate run of the tree it ran on, before the sequence hold: `key` taken before the commit
 * (the hook runs on the working files), `head` the commit it let through or HEAD when it failed, the steps its summary
 * names with their counts. Once written it goes to the store too; a record without a key goes to the worktree's git
 * folder only.
 */
export function draftHookRecord(params: {
	root: string
	/** The tree the commit records. */
	tree: string
	/** What the hook checked; absent when it cannot be told (a scoped hook that printed no base): never stored. */
	key?: CheckKey
	/** The base the hook printed it used, when a hook step is scoped. */
	base?: GateRecord['base']
	steps: RecordedStep[]
}): DraftedGateRecord {
	const draft: GateRecordDraft = {
		mode: HOOK_RECORD_MODE,
		at: new Date().toISOString(),
		head: readHead(params.root),
		stateHash: hashStateTree(params.tree),
		steps: params.steps,
		...(params.key && { key: params.key }),
		...(params.base && { base: params.base }),
	}
	return { draft, stored: true }
}

/** Records a rules run on the changed files. */
export function recordRules(params: {
	root: string
	files: string[]
	errors: number
	warnings: number
	/** The findings the opt-outs silenced, per rule; absent when none. */
	allowed?: AllowedCounts
}): void {
	const record: RulesRecord = {
		at: new Date().toISOString(),
		head: readHead(params.root),
		stateHash: computeStateHash(params.root),
		files: params.files,
		errors: params.errors,
		warnings: params.warnings,
		...(params.allowed !== undefined && { allowed: params.allowed }),
	}
	writeRecord({ root: params.root, name: RULES_RECORD_FILE, record })
}

/** The gate records of the worktree `root` is in, each mode that has one (a commit hook's among them). */
export function readGateRecords(root: string): GateRecord[] {
	return gateRecordsAt(gateRecordPathsOf(root))
}

/** The fast, full and hook records at the record files `paths` names, each mode that has a numbered one. */
export function gateRecordsAt(paths: GateRecordPaths): GateRecord[] {
	const modes: GateRecordMode[] = ['fast', 'full', HOOK_RECORD_MODE]
	return modes.flatMap((mode) => readGateRecordFile(paths[mode]) ?? [])
}

/**
 * The cases the gate's tdd step judged on the tree `stateHash` names, each label with its status there: from the latest gate
 * record of that tree whose tdd step listed them; undefined when no record of that tree did.
 */
export function readJudgedCases(params: {
	root: string
	stateHash: string
}): ReadonlyMap<string, CaseStatus> | undefined {
	const cases = judgedTddStep(params)?.cases
	return cases && new Map(cases.map((judged) => [judged.label, judged.status]))
}

/** The cases of that gate record a `revised` entry made something of, or that a red on the base flags. */
export function readJudgedRevisions(params: {
	root: string
	stateHash: string
}): readonly JudgedCase[] {
	const cases = judgedTddStep(params)?.cases ?? []
	return cases.filter((judged) => judged.revision || judged.flags)
}

/**
 * The grouped moved lines of the gate record `readJudgedCases` reads (the newest of the tree `stateHash`
 * whose tdd step judged cases); none when it holds none.
 */
export function readJudgedMoves(params: { root: string; stateHash: string }): string[] {
	return judgedTddStep(params)?.moved ?? []
}

/**
 * The case ids more than one case holds, as the gate record `readJudgedCases` reads keeps them; none when it
 * holds none.
 */
export function readJudgedDuplicates(params: {
	root: string
	stateHash: string
}): DuplicateCaseId[] {
	return judgedTddStep(params)?.duplicates ?? []
}

/**
 * The tdd step of the newest gate record of the tree `stateHash` whose tdd step judged cases; undefined
 * when none.
 */
function judgedTddStep(params: { root: string; stateHash: string }): RecordedStep | undefined {
	const newestFirst = readGateRecords(params.root)
		.filter((record) => record.stateHash === params.stateHash)
		.sort((first, second) => second.at.localeCompare(first.at))
	for (const record of newestFirst) {
		const step = record.steps.find((each) => each.name === TDD_STEP.name)
		if (step?.cases) return step
	}
	return undefined
}

/**
 * The last `dialecte gate --release` record of the worktree `root` is in; undefined when none. Kept apart from
 * `readGateRecords`: a failed release run never turns the card's ordinary gate lines red.
 */
export function readReleaseRecord(root: string): GateRecord | undefined {
	return readGateRecordFile(recordPathOf({ root, name: gateRecordName(RELEASE_RECORD_MODE) }))
}

/** The last `dialecte contrib` record of the worktree `root` is in; undefined when none. */
export function readContribRecord(root: string): GateRecord | undefined {
	return readGateRecordFile(recordPathOf({ root, name: gateRecordName('contrib') }))
}

/** The rules record of the worktree `root` is in; undefined when none. */
export function readRulesRecord(root: string): RulesRecord | undefined {
	return readRecord<RulesRecord>({ root, name: RULES_RECORD_FILE })
}
