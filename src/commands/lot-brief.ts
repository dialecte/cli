/**
 * `dialecte lot brief <id> --from <brief.json> --by <who> --reason <text>`: a started lot's public text rewritten - the
 * summary, the issue, the reviewer sections, step titles and behaviours, each lot's commit message, which its change
 * request shows - its lots' paths moved between its commit entries and lots appended (SCE-1), and nothing else (scope,
 * the steps' count, specs, branch, plan... stay as started; the lots never get shorter). The new brief passes the field
 * checks of a rewrite and the start's public-text checks; a move is signed by a person or the orchestrator from the
 * main checkout, places paths in the lot's effective scope only, and is judged against the paths the lot's worktree
 * committed (`lot-brief-moves.ts`). The brief
 * replaces the stored one whole, and a `brief` transition records the old and new hashes, who and why, the lot's state
 * and position kept.
 */
import { createHash } from 'node:crypto'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'

import { stableJson } from '../factory/stable-json.ts'
import { renderLotUsage } from '../lib/command-map/render-help.ts'
import { errorTextOf } from '../lib/error-reason.ts'
import { textOf } from '../lib/print/print.ts'
import { storedLotByRefusal } from '../lib/review-rounds/option-checks.ts'
import { readArguments } from '../lib/review-rounds/round-arguments.ts'
import { briefTextFaults, checkBriefFields } from '../lib/store/brief.ts'
import { readIdentity } from '../lib/store/identity.ts'
import { readCheckedLotState, registryOfLotFolder } from '../lib/store/lot-records.ts'
import { lotState } from '../lib/store/lot-state.ts'
import { folderPlanEntryIds } from '../lib/store/public-text.ts'
import { replaceWhole } from '../lib/store/publish.ts'
import { refuseWrongBy } from '../lib/store/record-rules.ts'
import { requiredLotOf } from '../lib/store/resolve-lot.ts'
import { signerRefusalOf } from '../lib/store/signer-rules.ts'
import { NEXT_BRIEF_SUFFIX, STORE_FILES, STORE_REFUSAL } from '../lib/store/store.constants.ts'
import { appendTransition } from '../lib/store/transitions.ts'
import { wiringLinesOf } from '../lib/wiring/wiring-lines.ts'
import { wiringBriefChangeOf } from '../lib/wiring/wiring-reads.ts'
import {
	entryPathsOf,
	isMoving,
	itemsOf,
	judgedMovesOf,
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

import type { LotStatusRefusal } from '../factory/json-schema/generated/lot-status.schema.generated.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { ParsedBrief } from '../lib/store/brief.types.ts'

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
	const unwritten = writeBrief({
		lotFolder,
		briefPath,
		by,
		reason,
		oldText,
		newText,
		now: params.now ?? new Date(),
	})
	if (unwritten !== undefined)
		return refused(LOT_BRIEF_LINES.transitionUnwritten.replace('{reason}', () => unwritten))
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
 * move signed by a session or outside the main checkout (read from the lists alone, before any git read); a field
 * check of a rewrite, a public-text check of the start (`briefTextFaults`, its first fault); a placed path outside the
 * effective scope; a committed path filed under another entry, or an uncommitted one moved into or out of an entry
 * owning committed work (the worktree read); then every wiring fault the new brief makes that the stored one lacks (one
 * line per site). No line when it passes: the wiring faults both briefs share are notes, the moves are printed, the
 * brief is written.
 */
function briefFaultLines(params: {
	old: unknown
	next: Record<string, unknown>
	root: string
	lotFolder: string
	cwd: string
	by: string
}): { refusals: string[]; notes: string[]; moved: string[] } {
	const fixed = fixedFieldChanged({ old: params.old, next: params.next })
	if (fixed !== undefined)
		return refusedWith(LOT_BRIEF_LINES.fixedField.replace('{field}', () => fixed))
	const oldLots = (params.old as Record<string, unknown> | null)?.lots
	const before = entryPathsOf(oldLots)
	const after = entryPathsOf(params.next.lots)
	const moving = isMoving({ before, after })
	const signer = moving ? moveSignerRefusalOf(params) : undefined
	if (signer !== undefined) return refusedWith(signer)
	const fields = checkBriefFields({ value: params.next, rules: 'rewrite' })
	const { brief } = fields
	if (brief === undefined) return refusedWith(faultLineOf(fields.refused[0]))
	const [textFault] = briefTextFaults({
		brief,
		root: params.root,
		ids: folderPlanEntryIds({ folder: params.lotFolder }),
	})
	if (textFault !== undefined) return refusedWith(faultLineOf(textFault))
	const lots = brief.lots
	const judged = moving
		? judgedMovesOf({ lotFolder: params.lotFolder, before, after: lots })
		: { moves: [] }
	if ('refusal' in judged) return refusedWith(judged.refusal)
	return {
		...wiringLinesOfBrief({ ...params, next: brief }),
		moved: movedLinesOf({
			moves: judged.moves,
			lots,
			kept: before.length,
			written: writtenPathsOf([oldLots, params.next.lots]),
		}),
	}
}

/** The one line of a brief fault: its detail, led by its field unless the detail names it already. */
function faultLineOf(fault: LotStatusRefusal): string {
	return LOT_BRIEF_LINES.refused.replace('{detail}', () =>
		fault.detail.startsWith(fault.field) ? fault.detail : `${fault.field}: ${fault.detail}`,
	)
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

/**
 * The new brief written beside the stored one (`brief.json.next`), its transition appended, then moved into place:
 * a kill between the two leaves the old brief and a pending next one, which the damage check reads as consistent (the
 * next verb's write replaces it). A transition that cannot be written takes the next brief back: nothing changed. The
 * reason it could not be written; undefined once written.
 */
function writeBrief(params: {
	lotFolder: string
	briefPath: string
	by: string
	reason: string
	oldText: string
	newText: string
	now: Date
}): string | undefined {
	const nextPath = `${params.briefPath}${NEXT_BRIEF_SUFFIX}`
	writeFileSync(nextPath, params.newText)
	try {
		recordBriefTransition(params)
	} catch (error) {
		rmSync(nextPath, { force: true })
		return (error as Error).message
	}
	replaceWhole({ path: params.briefPath, text: params.newText })
	rmSync(nextPath, { force: true })
	return undefined
}

/** The `brief` transition: the last one's state and position kept, the old and new hashes, who and why. */
function recordBriefTransition(params: {
	lotFolder: string
	by: string
	reason: string
	oldText: string
	newText: string
	now: Date
}): void {
	const identity = readIdentity({ lotFolder: params.lotFolder })
	appendTransition({
		lotFolder: params.lotFolder,
		next: function briefTransition({ last }) {
			return {
				at: params.now.toISOString(),
				lot: identity?.name ?? '',
				state: last?.state ?? 'working',
				position: last?.position ?? { step: 0, of: 0, station: null, round: null },
				cause: { kind: 'brief', by: params.by, reason: params.reason },
				question: null,
				simulated: identity?.simulated ?? false,
				brief: { from: sha256(params.oldText), to: sha256(params.newText) },
			}
		},
	})
}

function sha256(text: string): string {
	return createHash('sha256').update(text).digest('hex')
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
