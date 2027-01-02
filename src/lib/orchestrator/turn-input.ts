/** The document of one turn of a role. */
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import {
	TURN_BYTES_PER_GIGABYTE,
	TURN_LINE_TEMPLATES,
	TURN_NONE_LINES,
	TURN_PART_TITLES,
	TURN_QUEUE_NOTE,
	TURN_SEPARATORS,
	TURN_WORDS,
} from './turn-input.constants.ts'

import type {
	TurnFacts,
	TurnInputParams,
	TurnLot,
	TurnReadiness,
	TurnText,
	TurnWaitingEntry,
} from './turn-input.types.ts'

type TurnChangeRequest = TurnFacts['changeRequests'][number]

/** The document of one turn: the facts first, then each text between marks that hold its hash. Pure. */
export function turnInputLinesOf(params: TurnInputParams): readonly string[] {
	const { role, texts, facts } = params
	return [
		...headLinesOf({ role, facts }),
		...partOf({
			title: TURN_PART_TITLES.changeRequests,
			lines: facts.changeRequests.map(changeRequestLineOf),
			none: TURN_NONE_LINES.changeRequests,
		}),
		...partOf({
			title: TURN_PART_TITLES.commits,
			lines: facts.commits.map(commitLineOf),
			none: TURN_NONE_LINES.commits,
		}),
		...partOf({
			title: TURN_PART_TITLES.lots,
			lines: facts.lots.map(lotLineOf),
			none: TURN_NONE_LINES.lots,
		}),
		...waitingLinesOf({ waiting: facts.waiting }),
		...machineLinesOf({ machine: facts.machine }),
		TURN_PART_TITLES.texts,
		...texts.flatMap(textLinesOf),
	]
}

/** A text others wrote, in quotes on one line, so it can look like no part, mark or fact. */
function quotedOf(text: string): string {
	return JSON.stringify(text)
}

function partOf(params: {
	title: string
	lines: readonly string[]
	none: string
}): readonly string[] {
	const { title, lines, none } = params
	return [title, ...(lines.length === 0 ? [none] : lines), '']
}

function headLinesOf(params: { role: string; facts: TurnFacts }): readonly string[] {
	const { role, facts } = params
	return [
		TURN_PART_TITLES.turn,
		fillMessage({ template: TURN_LINE_TEMPLATES.role, values: { role } }),
		fillMessage({ template: TURN_LINE_TEMPLATES.time, values: { time: facts.at } }),
		fillMessage({
			template: TURN_LINE_TEMPLATES.repository,
			values: { repository: facts.repository },
		}),
		fillMessage({ template: TURN_LINE_TEMPLATES.head, values: { head: facts.head } }),
		'',
	]
}

function changeRequestLineOf(request: TurnChangeRequest): string {
	const { checks } = request
	const opening = fillMessage({
		template: TURN_LINE_TEMPLATES.changeRequest,
		values: {
			number: String(request.number),
			title: quotedOf(request.title),
			branch: quotedOf(request.branch),
			base: quotedOf(request.base),
			head: request.head,
		},
	})
	return [
		opening,
		...(request.draft ? [TURN_WORDS.draft] : []),
		...(request.queued ? [TURN_WORDS.queued] : []),
		fillMessage({ template: TURN_LINE_TEMPLATES.checks, values: { state: checks.state } }),
		...checkNamesOf({ template: TURN_LINE_TEMPLATES.failing, names: checks.failing }),
		...checkNamesOf({ template: TURN_LINE_TEMPLATES.pending, names: checks.pending }),
	].join(TURN_SEPARATORS.facts)
}

function checkNamesOf(params: { template: string; names: readonly string[] }): readonly string[] {
	const { template, names } = params
	if (names.length === 0) return []
	const quoted = names.map(quotedOf).join(TURN_SEPARATORS.names)
	return [fillMessage({ template, values: { names: quoted } })]
}

function commitLineOf(subject: string): string {
	return fillMessage({
		template: TURN_LINE_TEMPLATES.commit,
		values: { subject: quotedOf(subject) },
	})
}

function lotLineOf(lot: TurnLot): string {
	if ('damaged' in lot) {
		return fillMessage({ template: TURN_LINE_TEMPLATES.damagedLot, values: { name: lot.name } })
	}
	return fillMessage({
		template: TURN_LINE_TEMPLATES.lot,
		values: {
			name: lot.name,
			state: lot.state,
			worktree: workTreeOf({ path: lot.worktree }),
			next: nextOf({ command: lot.next }),
		},
	})
}

function workTreeOf(params: { path: string | null }): string {
	if (params.path === null) return TURN_WORDS.noWorkTree
	const values = { path: quotedOf(params.path) }
	return fillMessage({ template: TURN_LINE_TEMPLATES.workTree, values })
}

function nextOf(params: { command: string | null }): string {
	if (params.command === null) return TURN_WORDS.noNextCommand
	const values = { command: quotedOf(params.command) }
	return fillMessage({ template: TURN_LINE_TEMPLATES.next, values })
}

function waitingLinesOf(params: { waiting: TurnFacts['waiting'] }): readonly string[] {
	const { waiting } = params
	const title = TURN_PART_TITLES.waiting
	if (waiting === undefined) return [title, TURN_NONE_LINES.queueNotGiven, '']
	const { entries, unread } = waiting
	const unreadLines =
		unread === 0
			? []
			: [
					fillMessage({
						template: TURN_LINE_TEMPLATES.unread,
						values: { count: String(unread) },
					}),
				]
	const lines = [...entries.map(entryLineOf), ...unreadLines]
	const listed = lines.length === 0 ? [TURN_NONE_LINES.queueEmpty] : lines
	return [title, TURN_QUEUE_NOTE, ...listed, '']
}

function entryLineOf(entry: TurnWaitingEntry): string {
	const line = fillMessage({
		template: TURN_LINE_TEMPLATES.entry,
		values: {
			kind: entry.kind,
			lot: entry.lot === null ? TURN_WORDS.theLane : quotedOf(entry.lot),
			since: entry.since,
			text: quotedOf(entry.text),
		},
	})
	if (entry.readiness === null) return line
	return [line, readinessOf(entry.readiness)].join(TURN_SEPARATORS.facts)
}

function readinessOf(readiness: TurnReadiness): string {
	const { word, reasons } = readiness
	if (reasons.length === 0) return word
	const quoted = reasons.map(quotedOf).join(TURN_SEPARATORS.reasons)
	return fillMessage({
		template: TURN_LINE_TEMPLATES.readiness,
		values: { word, reasons: quoted },
	})
}

function machineLinesOf(params: { machine: TurnFacts['machine'] }): readonly string[] {
	const { load, diskFree } = params.machine
	const loadText = load === undefined ? TURN_WORDS.unknown : load.toFixed(1)
	return [
		TURN_PART_TITLES.machine,
		fillMessage({ template: TURN_LINE_TEMPLATES.load, values: { load: loadText } }),
		fillMessage({
			template: TURN_LINE_TEMPLATES.diskFree,
			values: { size: sizeOf({ bytes: diskFree }) },
		}),
		'',
	]
}

function sizeOf(params: { bytes: number | undefined }): string {
	if (params.bytes === undefined) return TURN_WORDS.unknown
	const amount = (params.bytes / TURN_BYTES_PER_GIGABYTE).toFixed(1)
	return fillMessage({ template: TURN_LINE_TEMPLATES.gigabytes, values: { amount } })
}

/** The text word for word, only its final line feed dropped, between its two marks. */
function textLinesOf(turnText: TurnText): readonly string[] {
	const { part, name, hash, text } = turnText
	const opening = fillMessage({
		template: TURN_LINE_TEMPLATES.openingMark,
		values: { part, name: quotedOf(name), hash },
	})
	const closing = fillMessage({
		template: TURN_LINE_TEMPLATES.closingMark,
		values: { part, hash },
	})
	return [opening, ...text.replace(/\n$/, '').split('\n'), closing]
}
