/**
 * One case id: the form a word names a case in (`<file>::<name>[ [project]]`), its label, its parse, whether it names a
 * case, what it resolves to among the known cases, and the nearest whole ids of one that names none.
 */
import { closestNames } from '../closest-names.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { shellWord } from '../shell-quote.ts'
import {
	CASE_ID_AMBIGUOUS,
	CASE_ID_NEAREST,
	CASE_ID_NO_KNOWN,
	CASE_ID_UNKNOWN,
	CASE_ID_UNLISTED_FILE,
	CUT_PIECE_SEPARATOR,
	NEAREST_CASE_ID_LIMIT,
} from './case-id.constants.ts'
import { notARed } from './classify-failure.ts'
import {
	CASE_ARGUMENT_SEPARATOR,
	CURLY_QUOTE_PATTERN,
	FOLDED_QUOTES,
	PROJECT_SUFFIX_PATTERN,
} from './tdd.constants.ts'

import type {
	CaseIdProjects,
	CaseIdReading,
	CaseIdResolution,
	ReceiptKind,
	TddLedger,
	TestCaseId,
	UnlistedFile,
} from './tdd.types.ts'

/** The word names a case (`<file>::<name>`), not a file or a glob. */
export function isCaseForm(word: string): boolean {
	return word.includes(CASE_ARGUMENT_SEPARATOR)
}

/**
 * A word split on its first `::`: the file part, and the rest from the separator on (the name and any suffix); the whole
 * word and `''` when it holds no separator.
 */
export function splitCaseId(word: string): { file: string; rest: string } {
	const at = word.indexOf(CASE_ARGUMENT_SEPARATOR)
	return at === -1 ? { file: word, rest: '' } : { file: word.slice(0, at), rest: word.slice(at) }
}

/** `file::name`, and ` [project]` when a project runs it. */
export function caseLabel(testCase: TestCaseId): string {
	return `${testCase.file}::${testCase.name}${testCase.project ? ` [${testCase.project}]` : ''}`
}

// dialecte-allow duplicate-read: parses one written id; findDuplicateCaseIds groups a run's cases by id
/**
 * The readings of a written id, split on its first `::`: the name with no project, and, when it ends in ` [p]`, also
 * the name without it in project `p` (first).
 */
export function parseCaseId(written: string): { file: string; readings: CaseIdReading[] } {
	const { file, rest } = splitCaseId(written)
	const name = rest.slice(CASE_ARGUMENT_SEPARATOR.length)
	const project = PROJECT_SUFFIX_PATTERN.exec(name)?.[1]
	const whole: CaseIdReading = { name, project: '' }
	if (project === undefined) return { file, readings: [whole] }
	return { file, readings: [{ name: name.slice(0, -` [${project}]`.length), project }, whole] }
}

/**
 * `written` names the case, quotes folded: it equals the case's label, or it carries no suffix and equals
 * `file::name` of a case a project runs. Labels compare whole, so a name ending in a literal ` [x]` matches its own.
 */
export function namesCase(params: { written: string; testCase: TestCaseId }): boolean {
	const written = foldQuotes(params.written)
	const { testCase } = params
	if (written === foldQuotes(caseLabel(testCase))) return true
	return testCase.project !== '' && written === foldQuotes(`${testCase.file}::${testCase.name}`)
}

// dialecte-allow duplicate-read: resolves one written id; findDuplicateCaseIds groups a run's cases by id
/**
 * The cases `written` names among `known`, in known order: one under `exact` (several projects without a suffix are
 * ambiguous, each listed by its printed id), every project's under `every`; none named gives the nearest whole ids. A
 * printed id names its case first; a whole title names its case only when one case has it.
 */
export function resolveCaseId<Case extends TestCaseId>(params: {
	written: string
	known: readonly Case[]
	projects: CaseIdProjects
}): CaseIdResolution<Case> {
	const named = namedCasesOf(params)
	if (named.length === 0) return { unknown: { nearest: nearestCaseIds(params) } }
	if (params.projects === 'exact' && named.length > 1) return { ambiguous: named.map(caseLabel) }
	return { cases: named }
}

/**
 * The known cases `written` names, in known order: those whose printed label it is when any is; else those titled with
 * its whole name when exactly one case is; else every case it names.
 */
function namedCasesOf<Case extends TestCaseId>(params: {
	written: string
	known: readonly Case[]
}): Case[] {
	const written = foldQuotes(params.written)
	const printed = params.known.filter((testCase) => foldQuotes(caseLabel(testCase)) === written)
	if (printed.length > 0) return printed
	const named = params.known.filter((testCase) => namesCase({ written: params.written, testCase }))
	const whole = wholeNameOf(params.written)
	const titled = named.filter((testCase) => foldQuotes(testCase.name) === whole)
	return titled.length === 1 ? titled : named
}

/** The name of a written id read whole (a trailing ` [p]` kept in it), quotes folded. */
function wholeNameOf(written: string): string {
	return foldQuotes(splitCaseId(written).rest.slice(CASE_ARGUMENT_SEPARATOR.length))
}

/**
 * The case a stored `accept` or `revised` entry names among `known` (a run's cases, a ledger's): the one whose printed
 * label it is (`entryNamesLabel`), as the verbs store it. It is unread when two known cases hold that label, or when it
 * names no project and its file and name are a case some project runs: an entry is never read as every project's. With
 * no known case of it, its reading (`caseReadingOf`): the case a reader holds no receipt of yet.
 */
export function entryCaseOf<Case extends TestCaseId>(params: {
	written: string
	known: readonly Case[]
}): { testCase: Case } | { unread: true } | { reading: TestCaseId } {
	const labelled = params.known.filter((testCase) =>
		entryNamesLabel({ entry: params.written, testCase }),
	)
	if (labelled.length === 1) return { testCase: labelled[0] }
	if (labelled.length > 1) return { unread: true }
	const reading = caseReadingOf(params)
	const runInAProject =
		reading.project === '' &&
		params.known.some(
			(testCase) =>
				testCase.project !== '' &&
				testCase.file === reading.file &&
				foldQuotes(testCase.name) === foldQuotes(reading.name),
		)
	return runInAProject ? { unread: true } : { reading }
}

/** A stored `accept` or `revised` entry names the case: it is the case's printed label, quotes folded (`sameCaseId`). */
export function entryNamesLabel(params: { entry: string; testCase: TestCaseId }): boolean {
	return sameCaseId({ left: params.entry, right: caseLabel(params.testCase) })
}

/**
 * The reading of a stored id the known cases back, with the case's own name, in the order `resolveCaseId` names them
 * (the printed label first, else the whole title when exactly one case has it, else the suffix's project); with none
 * named, its first reading (a trailing ` [p]` as project `p`). A project `''` names no project: the reader reads it in its case's.
 */
export function caseReadingOf(params: {
	written: string
	known: readonly TestCaseId[]
}): TestCaseId {
	const { file, readings } = parseCaseId(params.written)
	const [named] = namedCasesOf(params)
	if (named === undefined) return { file, ...readings[0] }
	if (foldQuotes(named.name) === wholeNameOf(params.written))
		return { file, name: named.name, project: '' }
	return { file, name: named.name, project: named.project }
}

// dialecte-allow duplicate-read: formats the id a verb stores from resolved cases; splitCaseId splits a word, findDuplicateCaseIds groups a run's cases
/**
 * The id a verb stores for the cases `written` resolved to: the canonical label of the case it spells whole (its own
 * quotes, its suffix); `file::name` with no suffix, the case's own name, when it was written without one and names
 * the case in every project.
 */
export function storedCaseIdOf(params: { written: string; cases: readonly TestCaseId[] }): string {
	const [first] = params.cases
	const spelled = params.cases.find((testCase) =>
		sameCaseId({ left: params.written, right: caseLabel(testCase) }),
	)
	if (spelled !== undefined) return caseLabel(spelled)
	return caseLabel({ file: first.file, name: first.name, project: '' })
}

// dialecte-allow duplicate-read: compares two written ids; findDuplicateCaseIds groups a run's cases by id
/** Two written ids are one id, curly and straight quotes compared alike. */
export function sameCaseId(params: { left: string; right: string }): boolean {
	return foldQuotes(params.left) === foldQuotes(params.right)
}

/**
 * The line of an id that resolved to no one case, `{written}` one shell word: no such case id, with its nearest ids or,
 * when the known set holds no case of its file, that; or the ambiguous line naming each project's label.
 */
export function caseIdRefusalOf(params: {
	written: string
	resolution: Exclude<CaseIdResolution, { cases: unknown[] }>
	known: readonly TestCaseId[]
}): string {
	const { resolution } = params
	const written = shellWord(params.written)
	if ('ambiguous' in resolution)
		return fillMessage({
			template: CASE_ID_AMBIGUOUS,
			values: {
				written,
				count: String(resolution.ambiguous.length),
				ids: resolution.ambiguous.map(shellWord).join(', '),
			},
		})
	const { nearest } = resolution.unknown
	const { file } = splitCaseId(params.written)
	const tail =
		nearest.length > 0
			? fillMessage({
					template: CASE_ID_NEAREST,
					values: { ids: nearest.map(shellWord).join(', ') },
				})
			: params.known.some((testCase) => testCase.file === file)
				? ''
				: fillMessage({ template: CASE_ID_NO_KNOWN, values: { file } })
	return fillMessage({ template: CASE_ID_UNKNOWN, values: { written, nearest: tail } })
}

// dialecte-allow duplicate-read: ranks labels for a reader; findDuplicateCaseIds groups a run's cases by id
/**
 * At most three known labels nearest `written`, in its file: those holding every piece of a cut id in order first (a
 * suffix's own project before the file's other projects, each in known order), then the closest names. A reading aid
 * only: nothing resolves through it.
 */
export function nearestCaseIds(params: {
	written: string
	known: readonly TestCaseId[]
}): string[] {
	const { file, readings } = parseCaseId(foldQuotes(params.written))
	const [reading] = readings
	if (reading.name === '') return []
	const inFile = params.known.filter((testCase) => testCase.file === file)
	const ranked = [
		...inFile.filter((testCase) => testCase.project === reading.project),
		...inFile.filter((testCase) => testCase.project !== reading.project),
	]
	const pieces = cutPiecesOf({ name: reading.name })
	const holding = ranked
		.filter((testCase) => holdsInOrder({ text: foldQuotes(testCase.name), pieces }))
		.map(caseLabel)
	const closest = closestNames({
		name: params.written,
		candidates: ranked.map(caseLabel).filter((label) => !holding.includes(label)),
		limit: NEAREST_CASE_ID_LIMIT,
	})
	return [...holding, ...closest].slice(0, NEAREST_CASE_ID_LIMIT)
}

/** The pieces of a name around each cut (`CUT_PIECE_SEPARATOR`), empty ones dropped. The name is not folded: callers fold first. */
export function cutPiecesOf(params: { name: string }): string[] {
	return params.name.split(CUT_PIECE_SEPARATOR).filter((piece) => piece !== '')
}

/** The text holds every piece, each after the one before. */
export function holdsInOrder(params: { text: string; pieces: readonly string[] }): boolean {
	let from = 0
	for (const piece of params.pieces) {
		const at = params.text.indexOf(piece, from)
		if (at === -1) return false
		from = at + piece.length
	}
	return true
}

/**
 * The distinct cases the ledger's receipts name (of `kind` only, when given), in the order of their first receipt: the
 * known set a stored or written id is read against.
 */
export function ledgerCasesOf(params: { ledger: TddLedger; kind?: ReceiptKind }): TestCaseId[] {
	const ids = new Map<string, TestCaseId>()
	for (const entry of params.ledger.entries) {
		if (entry.kind === 'freeze' || (params.kind !== undefined && entry.kind !== params.kind))
			continue
		const id = { file: entry.file, name: entry.name, project: entry.project }
		if (!ids.has(caseLabel(id))) ids.set(caseLabel(id), id)
	}
	return [...ids.values()]
}

/** The text with each curly quote as its straight counterpart (`FOLDED_QUOTES`). */
export function foldQuotes(text: string): string {
	return text.replace(CURLY_QUOTE_PATTERN, (quote) => FOLDED_QUOTES.get(quote) ?? quote)
}

/** The line of a test file of the change whose cases cannot be listed: its load error named, one cause one line. */
export function unlistedFileRefusalOf(unlisted: UnlistedFile): string {
	return fillMessage({
		template: CASE_ID_UNLISTED_FILE,
		values: { file: unlisted.file, error: notARed(unlisted.failure) },
	})
}
