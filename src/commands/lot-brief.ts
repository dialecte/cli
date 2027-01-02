/**
 * `dialecte lot brief <id> --from <brief.json> --by <who> --reason <text>`: a started lot's public text rewritten - the
 * summary, the issue, the reviewer sections, step titles and behaviours, each lot's commit message, which its change
 * request shows - its lots' paths moved between its commit entries and lots appended (SCE-1), and nothing else (scope,
 * the steps' count, specs, branch, plan... stay as started; the lots never get shorter). The new brief passes the field
 * checks of a rewrite and the start's public-text checks; a move is signed by a person or the orchestrator from the
 * main checkout, places paths in the lot's effective scope only, and is judged against the paths the lot's worktree
 * committed (`lot-brief-judge.ts`). The brief replaces the stored one whole, and a `brief` transition records the old and new hashes, who and why, the lot's state
 * and position kept.
 */
import { readFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

import { stableJson } from '../factory/stable-json.ts'
import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { errorTextOf } from '../lib/error-reason.ts'
import { textOf } from '../lib/print/print.ts'
import { storedLotByRefusal } from '../lib/review-rounds/option-checks.ts'
import { readArguments } from '../lib/review-rounds/round-arguments.ts'
import { checkBriefFields } from '../lib/store/brief.ts'
import { lotScopeOf, readCheckedLotState, registryOfLotFolder } from '../lib/store/lot-records.ts'
import { lotState } from '../lib/store/lot-state.ts'
import { folderPlanEntryIds } from '../lib/store/public-text.ts'
import { refuseWrongBy } from '../lib/store/record-rules.ts'
import { requiredLotOf } from '../lib/store/resolve-lot.ts'
import { signerRefusalOf } from '../lib/store/signer-rules.ts'
import { STORE_FILES, STORE_REFUSAL } from '../lib/store/store.constants.ts'
import { writeBrief } from '../lib/store/write-brief.ts'
import { wiringLinesOf } from '../lib/wiring/wiring-lines.ts'
import { wiringBriefChangeOf } from '../lib/wiring/wiring-reads.ts'
import { judgeNewBrief } from './lot-brief-judge.ts'
import {
	entryPathsOf,
	isMoving,
	itemsOf,
	movedLinesOf,
	moveSignerRefusalOf,
	writtenPathsOf,
} from './lot-brief-moves.ts'
import {
	APPENDABLE_LISTS,
	LOT_BRIEF_LINES,
	LOT_BRIEF_VALUE_OPTIONS,
	PUBLIC_LIST_FIELDS,
	PUBLIC_TEXT_FIELDS,
} from './lot-brief.constants.ts'
import { committedPathsOf } from './lot-committed-paths.ts'

import type { CommandResult } from '../lib/command-result.types.ts'
import type { ParsedBrief } from '../lib/store/brief.types.ts'
import type { WriteBriefOutcome } from '../lib/store/write-brief.types.ts'
import type { ScopeRead } from './lot-brief-judge.types.ts'

export function runLotBrief(params: { cwd: string; argv: string[]; now?: Date }): CommandResult {
	// read as every signing verb reads its line: the last value wins, every word after `--` is no option
	const read = readArguments({ argv: params.argv, valueOptions: LOT_BRIEF_VALUE_OPTIONS })
	if (typeof read === 'string') return { exitCode: 2, output: renderLotUsage() }
	const ids = read.words
	const [from, by, reason] = LOT_BRIEF_VALUE_OPTIONS.map((name) => read.values.get(name))
	if (ids.length !== 1 || !from || !by || !reason) return { exitCode: 2, output: renderLotUsage() }
	const required = requiredLotOf({ argument: ids[0], cwd: params.cwd, mode: 'write' })
	if (!('lot' in required)) return { exitCode: 2, output: textOf(required.lines) }
	const lotFolder = required.lot
	const lot = basename(lotFolder)
	const checked = readCheckedLotState({ lotFolder, registry: registryOfLotFolder(lotFolder) })
	if (checked === undefined || !('input' in checked))
		return refused(LOT_BRIEF_LINES.damaged.replaceAll('{lot}', () => lot))
	if (checked.input.identity.simulated)
		return refused(LOT_BRIEF_LINES.simulated.replace('{lot}', () => lot))
	const { state } = lotState(checked.input)
	if (state !== 'working' && state !== 'ready')
		return refused(LOT_BRIEF_LINES.notWorking.replace('{lot}', () => lot).replace('{state}', state))
	// the signer of the text first: the new brief is read only for a `--by` that may sign it
	const signerRefusal = textSignerRefusalOf({ lotFolder, by })
	if (signerRefusal !== undefined) return refused(signerRefusal)
	const briefPath = join(lotFolder, STORE_FILES.brief)
	const oldText = readFileSync(briefPath, 'utf8')
	const newText = readTextOf(resolve(params.cwd, from))
	if (newText === undefined)
		return refused(LOT_BRIEF_LINES.unreadable.replace('{path}', () => from))
	const parsed = parsedOf(newText)
	if (parsed === undefined) return refused(LOT_BRIEF_LINES.unread.replace('{path}', () => from))
	const fault = briefFaultLines({
		old: JSON.parse(oldText) as unknown,
		next: parsed,
		root: checked.input.identity.repository,
		lotFolder,
		cwd: params.cwd,
		by,
	})
	if (fault.refusals.length > 0) return { exitCode: 1, output: textOf(fault.refusals) }
	const changed = publicFieldsChanged({ old: JSON.parse(oldText) as unknown, next: parsed })
	if (changed.length === 0)
		return { exitCode: 0, output: textOf([LOT_BRIEF_LINES.unchanged.replace('{lot}', () => lot)]) }
	const outcome = writeBrief({
		lotFolder,
		by,
		reason,
		now: params.now ?? new Date(),
		judged: oldText,
		next: function judgedText() {
			return { text: newText }
		},
	})
	if ('refused' in outcome) return refused(unwrittenLineOf(outcome))
	return {
		exitCode: 0,
		output: textOf([
			...fault.moved,
			...fault.notes,
			LOT_BRIEF_LINES.rewritten
				.replace('{lot}', () => lot)
				.replace('{fields}', () => changed.join(', '))
				.replace('{by}', () => by),
		]),
	}
}

/**
 * Why `by` cannot sign the brief's text (SGN-1 D7): blank or of several lines, a placeholder, or a forbidden word;
 * undefined for any other signer.
 */
function textSignerRefusalOf(params: { lotFolder: string; by: string }): string | undefined {
	const { lotFolder, by } = params
	try {
		refuseWrongBy(by)
	} catch (error) {
		if ((error as Error).name !== STORE_REFUSAL) throw error
		return LOT_BRIEF_LINES.refused.replace('{detail}', () => errorTextOf(error))
	}
	return (
		signerRefusalOf({ form: 'brief', verb: 'lot brief', by }) ??
		storedLotByRefusal({ lotFolder, verb: 'brief', by })
	)
}

/**
 * Why the new brief is refused, as lines, in the order of SCE-1 step 2: a field only the start sets changed; a path
 * move signed by a session or outside the main checkout (read from the lists alone, before any git read); what the
 * shared judge refuses (`judgeNewBrief`: fields, public text, moves); then every wiring fault the new brief makes that
 * the stored one lacks (one line per site). No line when it passes: the wiring faults both briefs share are notes, the
 * moves are printed, the brief is written.
 */
function briefFaultLines(params: {
	old: unknown
	next: Record<string, unknown>
	root: string
	lotFolder: string
	cwd: string
	by: string
}): { refusals: string[]; notes: string[]; moved: string[] } {
	const { lotFolder } = params
	const fixed = fixedFieldChanged({ old: params.old, next: params.next })
	if (fixed !== undefined)
		return refusedWith(LOT_BRIEF_LINES.fixedField.replace('{field}', () => fixed))
	const oldLots = (params.old as Record<string, unknown> | null)?.lots
	const before = entryPathsOf(oldLots)
	const moving = isMoving({ before, after: entryPathsOf(params.next.lots) })
	const signer = moving ? moveSignerRefusalOf(params) : undefined
	if (signer !== undefined) return refusedWith(signer)
	const judged = judgeNewBrief({
		lot: basename(lotFolder),
		old: params.old,
		next: params.next,
		root: params.root,
		ids: folderPlanEntryIds({ folder: lotFolder }),
		scope: function effectiveScope() {
			return scopeReadOf(lotFolder)
		},
		committed: function committedPaths() {
			return committedPathsOf({ lotFolder })
		},
	})
	if ('refusal' in judged)
		return refusedWith(LOT_BRIEF_LINES.refused.replace('{detail}', () => judged.refusal))
	return {
		...wiringLinesOfBrief({ ...params, next: judged.brief }),
		moved: movedLinesOf({
			moves: judged.moves,
			lots: judged.brief.lots,
			kept: before.length,
			written: writtenPathsOf([oldLots, params.next.lots]),
		}),
	}
}

/** The lot's effective scope, or the count of its scope lines that do not read (a scope has no entries only then). */
function scopeReadOf(lotFolder: string): ScopeRead {
	const { effective, unreadable = 0 } = lotScopeOf({ lotFolder })
	return effective === null ? { unreadable } : { entries: effective }
}

/** A refusal of the new brief: its one line, no note, no move. */
function refusedWith(line: string): { refusals: string[]; notes: string[]; moved: string[] } {
	return { refusals: [line], notes: [], moved: [] }
}

/** The wiring lines of a new brief that passes the other checks: refusals for what it makes worse, notes for the rest. */
function wiringLinesOfBrief(params: {
	old: unknown
	next: ParsedBrief | undefined
	lotFolder: string
}): { refusals: string[]; notes: string[] } {
	const lot = basename(params.lotFolder)
	const change = wiringBriefChangeOf({
		lotFolder: params.lotFolder,
		stored: checkBriefFields({ value: params.old, rules: 'rewrite' }).brief,
		next: params.next,
	})
	return {
		refusals: wiringLinesOf({ faults: change.added, verb: 'brief', lot }).map((line) =>
			LOT_BRIEF_LINES.refused.replace('{detail}', () => line),
		),
		notes: wiringLinesOf({ faults: change.shared, verb: 'brief', lot, shared: true }),
	}
}

/** The line of a brief the writer refused: the unwritten transition has its own wording. */
function unwrittenLineOf(outcome: Extract<WriteBriefOutcome, { refused: string }>): string {
	return outcome.by === 'transition'
		? LOT_BRIEF_LINES.transitionUnwritten.replace('{reason}', () => outcome.refused)
		: LOT_BRIEF_LINES.refused.replace('{detail}', () => outcome.refused)
}

/** The text of the file at `path`; undefined when it cannot be read. */
function readTextOf(path: string): string | undefined {
	try {
		return readFileSync(path, 'utf8')
	} catch {
		return undefined
	}
}

function parsedOf(text: string): Record<string, unknown> | undefined {
	try {
		const value: unknown = JSON.parse(text)
		return value !== null && typeof value === 'object' && !Array.isArray(value)
			? (value as Record<string, unknown>)
			: undefined
	} catch {
		return undefined
	}
}

/**
 * The first field the new brief changes that only the start sets: any top-level field but the public ones, then a
 * public list's length (an appendable list may only grow, SCE-1 D1), then an existing item's field but its public
 * ones; undefined when it changes none.
 */
function fixedFieldChanged(params: {
	old: unknown
	next: Record<string, unknown>
}): string | undefined {
	const old = (params.old ?? {}) as Record<string, unknown>
	const publicKeys = [...PUBLIC_TEXT_FIELDS, ...Object.keys(PUBLIC_LIST_FIELDS)]
	const keys = [...new Set([...Object.keys(old), ...Object.keys(params.next)])]
	const top = keys.find(
		(key) => !publicKeys.includes(key) && stableJson(old[key]) !== stableJson(params.next[key]),
	)
	if (top !== undefined) return top
	for (const [list, fields] of Object.entries(PUBLIC_LIST_FIELDS)) {
		const before = itemsOf(old[list])
		const after = itemsOf(params.next[list])
		const lengthKept = APPENDABLE_LISTS.includes(list)
			? after.length >= before.length
			: after.length === before.length
		if (!lengthKept) return list
		for (const [index, item] of before.entries()) {
			const next = after[index] ?? {}
			const field = [...new Set([...Object.keys(item), ...Object.keys(next)])].find(
				(key) => !fields.includes(key) && stableJson(item[key]) !== stableJson(next[key]),
			)
			if (field !== undefined) return `${list}[${index}].${field}`
		}
	}
	return undefined
}

/**
 * The public fields the new brief changes, as their refusals would name them: the text fields, then each list's, then
 * each appended item.
 */
function publicFieldsChanged(params: { old: unknown; next: Record<string, unknown> }): string[] {
	const old = (params.old ?? {}) as Record<string, unknown>
	const top = PUBLIC_TEXT_FIELDS.filter(
		(key) => stableJson(old[key]) !== stableJson(params.next[key]),
	)
	const lists = Object.entries(PUBLIC_LIST_FIELDS).flatMap(function listFields([list, fields]) {
		const after = itemsOf(params.next[list])
		return itemsOf(old[list]).flatMap((item, index) =>
			fields.flatMap((field) =>
				fieldChanges({
					path: `${list}[${index}].${field}`,
					before: item[field],
					after: after[index]?.[field],
				}),
			),
		)
	})
	const appended = APPENDABLE_LISTS.flatMap(function appendedItems(list) {
		const kept = itemsOf(old[list]).length
		return itemsOf(params.next[list])
			.slice(kept)
			.map((_item, offset) => `${list}[${kept + offset}]`)
	})
	return [...top, ...lists, ...appended]
}

/** How a public field changed: a list field per element when its length holds, else the field whole; [] unchanged. */
function fieldChanges(params: { path: string; before: unknown; after: unknown }): string[] {
	const { path, before, after } = params
	if (Array.isArray(before) && Array.isArray(after) && before.length === after.length)
		return before.flatMap((value: unknown, index) =>
			stableJson(value) === stableJson(after[index]) ? [] : [`${path}[${index}]`],
		)
	return stableJson(before) === stableJson(after) ? [] : [path]
}

function refused(line: string): CommandResult {
	return { exitCode: 1, output: textOf([line]) }
}
