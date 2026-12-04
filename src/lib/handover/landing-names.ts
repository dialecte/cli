/**
 * The model-name holds of a landing: the names a lot's texts must not hold (`landingNamesOf`) and one pure predicate
 * per text (a commit message, a changelog entry, the title, the body above its kept part), each giving its first fault.
 */
import { lstatSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'

import { linesAboveKept } from '../change-request/sent-body.ts'
import { readEvents } from '../events/read-events.ts'
import { SHORT_SHA_LENGTH } from '../gate-records/gate-records.constants.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { tierModelNames } from '../models/model-names.ts'
import { wholeWordsPatternOf } from '../rules/forbidden-words.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import {
	EVENTS_NOT_A_FILE_REASON,
	LANDING_NAME_LINES,
	RECORDED_NAME_FIELDS,
	STATION_EVENT_KINDS,
} from './landing-names.constants.ts'

import type { ChangeRequestText } from '../change-request/change-request.types.ts'
import type { HostNouns } from '../host/host.types.ts'
import type { LotCommit } from '../rules/commit-messages.types.ts'
import type { LandingChangeEntry, LandingNameFault, LandingNames } from './landing-names.types.ts'

/**
 * The names of the tier map and those the lot's station events record (`vendor`, `model`), without duplicates (case
 * ignored); the refusal of something at the events path that is not a readable file. Nothing at that path reads as the
 * tier names only.
 */
export function landingNamesOf(params: { lotFolder: string }): LandingNames {
	const file = join(params.lotFolder, STORE_FILES.events)
	let recorded: string[]
	try {
		const notAFile = notAFileReasonOf({ file })
		if (notAFile !== undefined) return unreadableRefusalOf({ file, reason: notAFile })
		recorded = recordedNamesOf({ file })
	} catch (error) {
		return unreadableRefusalOf({ file, reason: (error as Error).message })
	}
	const seen = new Set<string>()
	const names = [...tierModelNames(), ...recorded].filter(function firstSpelling(name) {
		const key = name.toLowerCase()
		if (seen.has(key)) return false
		seen.add(key)
		return true
	})
	return { names }
}

/** The first name a commit message line holds: the oldest commit, its first line, its first match. */
export function commitNameFault(params: {
	names: readonly string[]
	commits: readonly LotCommit[]
}): LandingNameFault | undefined {
	for (const commit of params.commits) {
		const found = firstNameInLines({ names: params.names, lines: commit.message.split('\n') })
		if (found !== undefined)
			return { where: 'commit', sha: commit.sha, line: found.line, name: found.name }
	}
	return undefined
}

/** The first name a changelog entry line holds, entries in the order given. */
export function changesNameFault(params: {
	names: readonly string[]
	entries: readonly LandingChangeEntry[]
}): LandingNameFault | undefined {
	for (const entry of params.entries) {
		const found = firstNameInLines({ names: params.names, lines: entry.text.split('\n') })
		if (found !== undefined)
			return { where: 'changes', file: entry.file, line: found.line, name: found.name }
	}
	return undefined
}

/** The first name the rendered title holds. */
export function titleNameFault(params: {
	names: readonly string[]
	title: string
}): LandingNameFault | undefined {
	const name = nameIn({ pattern: namePatternOf({ names: params.names }), text: params.title })
	return name === undefined ? undefined : { where: 'title', name }
}

/** The first name a body line above its kept part holds, with its line number in the whole body. */
export function bodyNameFault(params: {
	names: readonly string[]
	template: string
	body: string
}): LandingNameFault | undefined {
	const lines = linesAboveKept({ template: params.template, body: params.body })
	const found = firstNameInLines({ names: params.names, lines: lines.map((entry) => entry.text) })
	if (found === undefined) return undefined
	return { where: 'body', line: lines[found.line - 1].line, name: found.name }
}

/**
 * The refusal of a rendered title or body that names a model or a vendor, or of a record of names that cannot be read;
 * undefined when the text names none. The title is read first.
 */
export function textNameRefusalOf(params: {
	lotFolder: string
	template: string
	text: ChangeRequestText
	nouns: HostNouns
}): string | undefined {
	const known = landingNamesOf({ lotFolder: params.lotFolder })
	if ('refusal' in known) return known.refusal
	const { names } = known
	const fault =
		titleNameFault({ names, title: params.text.title }) ??
		bodyNameFault({ names, template: params.template, body: params.text.body })
	return fault === undefined
		? undefined
		: nameRefusalOf({ fault, nouns: params.nouns, lotFolder: params.lotFolder })
}

/** The refusal text of `fault`, its place and its name filled in. */
export function nameRefusalOf(params: {
	fault: LandingNameFault
	nouns: HostNouns
	lotFolder: string
}): string {
	const { fault } = params
	return fillMessage({
		template: LANDING_NAME_LINES[fault.where],
		values: {
			...params.nouns,
			lot: basename(params.lotFolder),
			name: fault.name,
			...('sha' in fault ? { sha: fault.sha.slice(0, SHORT_SHA_LENGTH) } : {}),
			...('file' in fault ? { file: fault.file } : {}),
			...('line' in fault ? { line: String(fault.line) } : {}),
		},
	})
}

/**
 * Why `file` holds no readable events file though something stands at its path (it reads the file system, links
 * followed); undefined when nothing stands there or it is a file. It throws on a link to nothing, a link loop or a
 * path it cannot stat: the caller keeps it inside its `try` so that throw becomes the unreadable refusal.
 */
function notAFileReasonOf(params: { file: string }): string | undefined {
	if (lstatSync(params.file, { throwIfNoEntry: false }) === undefined) return undefined
	return statSync(params.file).isFile() ? undefined : EVENTS_NOT_A_FILE_REASON
}

// dialecte-allow duplicate-read: it refuses an events path whose recorded names cannot be read; the keep refusal names a keep file a person repairs by hand
/** The unreadable refusal of `file`, its reason filled in. */
function unreadableRefusalOf(params: { file: string; reason: string }): LandingNames {
	return {
		refusal: fillMessage({ template: LANDING_NAME_LINES.unreadable, values: params }),
	}
}

/** The vendor and model strings of the station start and end events in `file`, trimmed, empty ones left out. */
function recordedNamesOf(params: { file: string }): string[] {
	return readEvents(params)
		.events.filter((event) => STATION_EVENT_KINDS.includes(event.kind))
		.flatMap((event) => RECORDED_NAME_FIELDS.map((field) => event[field]))
		.filter((value): value is string => typeof value === 'string' && value.trim() !== '')
		.map((value) => value.trim())
}

/** The first line holding a name, its 1-based number and the name as the line spells it. */
function firstNameInLines(params: {
	names: readonly string[]
	lines: readonly string[]
}): { line: number; name: string } | undefined {
	const pattern = namePatternOf({ names: params.names })
	for (const [index, text] of params.lines.entries()) {
		const name = nameIn({ pattern, text })
		if (name !== undefined) return { line: index + 1, name }
	}
	return undefined
}

/** The pattern of `names`: whole, whatever the case, the longest first; undefined for no name. Built once per call. */
function namePatternOf(params: { names: readonly string[] }): RegExp | undefined {
	if (params.names.length === 0) return undefined
	const longestFirst = [...params.names].sort((left, right) => right.length - left.length)
	return new RegExp(wholeWordsPatternOf({ words: longestFirst }).source, 'iu')
}

/** The first name `text` holds, as it spells it: the longest of the names that match. */
function nameIn(params: { pattern: RegExp | undefined; text: string }): string | undefined {
	return params.pattern?.exec(params.text)?.[1]
}
