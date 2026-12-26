/** A design's saved reviews (FIX-design-needs-critic): what each says; nothing records who wrote one. */
import { readdirSync, statSync } from 'node:fs'
import { basename, join } from 'node:path'

import { realPathOf } from '../file-system.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { designFileContentOf, isDesignFileRefusal } from './design-file.ts'
import { designHashOf } from './design-records.ts'
import {
	OPEN_FENCE_VERDICT,
	REVIEW_OPENING_KEYS,
	REVIEW_PRINTED_KEYS,
	REVIEW_SUPERSEDES_KEY,
	VERDICT_NOT_READ,
} from './design-verdicts.constants.ts'
import {
	REVIEW_DESIGN_KEY,
	REVIEW_EMPHASIS,
	REVIEW_EXTENSION,
	REVIEW_FENCE_CLOSING,
	REVIEW_FENCE_MAX_INDENT,
	REVIEW_FENCE_OPENING,
	REVIEW_HASH_LENGTHS,
	REVIEW_HASH_SPOILER,
	REVIEW_HEX_RUN,
	REVIEW_LEADING_EMPHASIS,
	REVIEW_LINE_MARKERS,
	REVIEW_TRAILING_EMPHASIS,
	REVIEW_VERDICT_KEY,
	VERDICT_DISAGREE,
	VERDICT_NOT_READY,
	VERDICT_READY,
	VERDICT_READY_FOLLOWERS,
	VERDICT_SHOWN_LENGTH,
} from './design.constants.ts'

import type {
	FenceStep,
	MisplacedLine,
	ReviewKeyLine,
	ReviewKeyValue,
	ReviewLines,
	ReviewReading,
} from './design-verdicts.types.ts'
import type {
	DesignFileContent,
	DesignFileRefusal,
	DesignReviews,
	FenceLine,
	OpenFence,
	VerdictFile,
	VerdictRead,
	VerdictStanding,
	VerdictWord,
} from './design.types.ts'

/**
 * A review's named designs and its verdict, read from its key lines wherever they stand (fence, quote or comment).
 *
 * @intent read which design a saved review read and whether it passed it
 * @internal
 */
export function verdictOfText(params: { text: string }): VerdictRead {
	const lines = reviewLinesOf(params.text)
	const designs = hashesOf({
		lines: [...lines.opening, ...lines.below],
		key: REVIEW_DESIGN_KEY,
	})
	const { verdict } = readingOf(lines)
	return verdict === undefined ? { designs } : { designs, verdict }
}

/**
 * The first key line below the opening lines of a review that is not read; undefined for any other review.
 *
 * @intent name the line that keeps a review from being read
 * @internal
 */
export function misplacedLineOf(params: { text: string }): MisplacedLine | undefined {
	const found = readingOf(reviewLinesOf(params.text)).misplaced
	return found && { key: REVIEW_PRINTED_KEYS[found.key] ?? found.key, line: found.number }
}

/**
 * The `*.md` files directly in `folder`, links followed, but the unreadable, empty, non-UTF-8 and scratch ones, the
 * recorded design and any copy of its bytes; `gone` when the folder is.
 *
 * @intent find a design's saved reviews beside it, by what they say
 * @internal
 */
export function readVerdictFolder(params: {
	folder: string
	recorded: string
	recordedHash: string
	cwd: string
	sharedTemporaryRoots: readonly string[]
}): VerdictFile[] | 'gone' {
	const entries = folderEntriesOf(params.folder)
	if (entries === undefined) return 'gone'
	const recorded = realPathOf(params.recorded)
	return entries
		.filter(function isReview(entry) {
			return entry.endsWith(REVIEW_EXTENSION)
		})
		.sort()
		.flatMap(function readEntry(entry) {
			const content = designFileContentOf({
				file: join(params.folder, entry),
				cwd: params.cwd,
				sharedTemporaryRoots: params.sharedTemporaryRoots,
			})
			if (isDesignFileRefusal(content) || content.file === recorded) return []
			const file = verdictFileOf({ content, name: entry })
			return file.hash === params.recordedHash ? [] : [file]
		})
}

/** The review files a person named, each read once, and the refusal of each that cannot be read as one. */
function readNamedVerdictFiles(params: {
	files: readonly string[]
	cwd: string
	sharedTemporaryRoots: readonly string[]
}): { files: VerdictFile[]; refusals: DesignFileRefusal[] } {
	const reads = params.files.map(function readNamed(file) {
		return designFileContentOf({
			file,
			cwd: params.cwd,
			sharedTemporaryRoots: params.sharedTemporaryRoots,
		})
	})
	return {
		files: reads.flatMap(function fileOf(read) {
			return isDesignFileRefusal(read)
				? []
				: [verdictFileOf({ content: read, name: basename(read.file) })]
		}),
		refusals: reads.filter(isDesignFileRefusal),
	}
}

/**
 * `blocked` when a file naming `hash` says anything but READY and no READY one supersedes it, else `ready` when one
 * says READY, else `missing`; with the READY files of an `earlier` hash and the files naming it without a verdict.
 *
 * @intent tell whether a saved review passed exactly the design being approved
 * @internal
 */
export function verdictStandingOf(params: {
	hash: string
	earlier: readonly string[]
	files: readonly VerdictFile[]
}): VerdictStanding {
	const { hash } = params
	const naming = params.files.filter(function namesTheHash(file) {
		return namesHash({ read: file.read, hash })
	})
	const ready = naming.filter(function saysReady(file) {
		return file.read.verdict?.word === 'ready'
	})
	const superseded = supersededHashesOf({ ready, naming })
	const blocking = naming.filter(function saysOtherUnanswered(file) {
		const word = file.read.verdict?.word
		return word !== undefined && word !== 'ready' && !superseded.has(file.hash)
	})
	const noVerdict = naming
		.filter(function holdsNoVerdict(file) {
			return file.read.verdict === undefined
		})
		.map(nameOf)
	const earlierReady = params.files
		.filter(function readyElsewhere(file) {
			return file.read.verdict?.word === 'ready' && !namesHash({ read: file.read, hash })
		})
		.flatMap(function earlierNamed(file) {
			return params.earlier
				.filter(function namedThere(earlier) {
					return earlier !== hash && namesHash({ read: file.read, hash: earlier })
				})
				.map(function entryOf(earlier) {
					return { name: file.name, hash: earlier }
				})
		})
	return {
		state: blocking.length > 0 ? 'blocked' : ready.length > 0 ? 'ready' : 'missing',
		ready,
		blocking,
		earlierReady,
		noVerdict,
	}
}

/**
 * The reviews of `folder` (none when gone) and the `named` ones, each real path once; the named files refused, naming
 * another hash or no verdict (left out of the standing); and where the rest stand.
 *
 * @intent gather every saved review a design approval rests on, and what is wrong with the ones a person named
 * @internal
 */
export function designReviewsOf(params: {
	folder: string
	recorded: string
	recordedHash: string
	earlier: readonly string[]
	named: readonly string[]
	cwd: string
	sharedTemporaryRoots: readonly string[]
}): DesignReviews {
	const { recordedHash } = params
	const scanned = readVerdictFolder(params)
	const named = readNamedVerdictFiles({
		files: params.named,
		cwd: params.cwd,
		sharedTemporaryRoots: params.sharedTemporaryRoots,
	})
	const scannedFiles = uniqueByFile(scanned === 'gone' ? [] : scanned)
	const seen = new Set(scannedFiles.map(fileOf))
	const namedFiles = uniqueByFile(named.files)
	const namesOther = namedFiles.filter(function namesOtherHash(file) {
		return !namesHash({ read: file.read, hash: recordedHash })
	})
	const namedNoVerdict = namedFiles.filter(function holdsNoVerdict(file) {
		return namesHash({ read: file.read, hash: recordedHash }) && file.read.verdict === undefined
	})
	// a named file refused (another hash, no verdict) is named once, by its refusal, never again as a hint
	const refused = new Set([...namesOther, ...namedNoVerdict].map(fileOf))
	const extra = namedFiles.filter(function counted(file) {
		return !seen.has(file.file) && !refused.has(file.file)
	})
	const scannedCounted = scannedFiles.filter(function notRefused(file) {
		return !refused.has(file.file)
	})
	return {
		folder: scanned === 'gone' ? 'gone' : 'read',
		refusals: named.refusals,
		namesOther: namesOther.map(fileOf),
		namedNoVerdict: namedNoVerdict.map(fileOf),
		standing: verdictStandingOf({
			hash: recordedHash,
			earlier: params.earlier,
			files: [...scannedCounted, ...extra],
		}),
	}
}

/** The sha256 a `ready` `Supersedes:` line fits, one file only: proof the bytes existed before the line. */
function supersededHashesOf(params: {
	ready: readonly VerdictFile[]
	naming: readonly VerdictFile[]
}): ReadonlySet<string> {
	const prefixes = params.ready.flatMap(function prefixesOf(file) {
		return hashesOf({ lines: reviewLinesOf(file.text).opening, key: REVIEW_SUPERSEDES_KEY })
	})
	return new Set(
		prefixes.flatMap(function onlyFit(prefix) {
			const fits = params.naming.filter(function startsWithIt(file) {
				return file.hash.startsWith(prefix)
			})
			return fits.length === 1 ? fits.map(hashOf) : []
		}),
	)
}

/** A review's key lines. Its opening lines are the unbroken run from line 1: nothing can open inside it. */
function reviewLinesOf(text: string): ReviewLines {
	const opening: ReviewKeyLine[] = []
	const below: ReviewKeyLine[] = []
	let fence: OpenFence | undefined
	for (const [index, raw] of text.split('\n').entries()) {
		fence = fenceAfter({ fence, line: fenceLineOf(raw) })
		const first = opening.length === index ? openingLineOf(raw) : undefined
		if (first !== undefined) {
			opening.push({ ...first, number: index + 1 })
			continue
		}
		const further = furtherLineOf(raw)
		if (further !== undefined) below.push({ ...further, number: index + 1 })
	}
	return { opening, below, openFence: fence !== undefined }
}

/** The line as an opening one; undefined when it ends their run, as a fence does (backticks). */
function openingLineOf(raw: string): ReviewKeyValue | undefined {
	if (raw !== raw.trimStart()) return undefined
	const line = raw.replace(REVIEW_LINE_MARKERS.list, '')
	if (REVIEW_FENCE_OPENING.test(line.trimEnd())) return undefined
	const pair = keyValueOf(line)
	return pair && REVIEW_OPENING_KEYS.includes(pair.key) ? pair : undefined
}

/** The line as a key line below the opening ones, its indentation and marks off; prose naming no hash is none. */
function furtherLineOf(raw: string): ReviewKeyValue | undefined {
	const pair = keyValueOf(unmarkedLineOf(raw.trim()))
	if (pair === undefined || !REVIEW_OPENING_KEYS.includes(pair.key)) return undefined
	return pair.key === REVIEW_VERDICT_KEY || hashPrefixOf(pair.value) ? pair : undefined
}

/** The hash prefixes the lines of one key name. */
function hashesOf(params: { lines: readonly ReviewKeyLine[]; key: string }): string[] {
	return params.lines.flatMap(function namedOn(line) {
		const named = line.key === params.key ? hashPrefixOf(line.value) : undefined
		return named === undefined ? [] : [named]
	})
}

/** Whether a review names `hash`: one of its `Design:` lines holds a prefix of it. */
function namesHash(params: { read: VerdictRead; hash: string }): boolean {
	const hash = params.hash.toLowerCase()
	return params.read.designs.some(function isPrefix(prefix) {
		return hash.startsWith(prefix)
	})
}

/** A review read from its one buffer: real path, shown name, the bytes' sha256, text and parse. */
function verdictFileOf(params: { content: DesignFileContent; name: string }): VerdictFile {
	const { file, bytes, text } = params.content
	return {
		file,
		name: params.name,
		hash: designHashOf(bytes),
		text,
		read: verdictOfText({ text }),
	}
}

/** The names a folder holds; undefined when it is gone or no folder. */
function folderEntriesOf(folder: string): string[] | undefined {
	try {
		return statSync(folder).isDirectory() ? readdirSync(folder) : undefined
	} catch {
		return undefined
	}
}

/** A raw line as a fence reads it: its indentation in spaces (a tab counts four) and the rest. */
function fenceLineOf(raw: string): FenceLine {
	const rest = raw.trimStart()
	const indent = raw.slice(0, raw.length - rest.length).replaceAll('\t', '    ').length
	return { indent, rest: rest.trimEnd() }
}

/** The fence a line opens: 0 to 3 spaces, 3+ backticks or tildes, no backtick in a backtick fence's info. */
function openedFenceOf(line: FenceLine): OpenFence | undefined {
	if (line.indent > REVIEW_FENCE_MAX_INDENT) return undefined
	const match = REVIEW_FENCE_OPENING.exec(line.rest)
	if (match === null) return undefined
	const run = match[1] ?? ''
	const character = run.charAt(0)
	if (character === '`' && (match[2] ?? '').includes('`')) return undefined
	return { character, length: run.length }
}

/** The fence left open after a line: a run of its character, at least as long, nothing after, closes one. */
function fenceAfter(params: FenceStep): OpenFence | undefined {
	const { fence, line } = params
	if (fence === undefined) return openedFenceOf(line)
	if (line.indent > REVIEW_FENCE_MAX_INDENT) return fence
	const run = REVIEW_FENCE_CLOSING.exec(line.rest)?.[1]
	const closes = run?.charAt(0) === fence.character && run.length >= fence.length
	return closes ? undefined : fence
}

/** A trimmed line with its quote, heading, list and emphasis marks stripped until none leads it. */
function unmarkedLineOf(line: string): string {
	const { quote, heading, list } = REVIEW_LINE_MARKERS
	let rest = line
	for (;;) {
		const block = quote.exec(rest) ?? heading.exec(rest) ?? list.exec(rest)
		const marker = block ?? REVIEW_LEADING_EMPHASIS.exec(rest)
		if (marker === null) return rest
		rest = rest.slice(marker[0].length)
	}
}

/** An open fence's verdict, else that of its lines; a READY or none with a key line further down is not read. */
function readingOf(lines: ReviewLines): ReviewReading {
	if (lines.openFence) return { verdict: OPEN_FENCE_VERDICT }
	const verdict = verdictOfLines(lines)
	const passing = verdict === undefined || verdict.word === 'ready'
	const misplaced = passing ? lines.below[0] : undefined
	if (misplaced === undefined) return { verdict }
	const line = String(misplaced.number)
	const written = fillMessage({ template: VERDICT_NOT_READ, values: { line } })
	return { verdict: { word: 'unrecognized', written }, misplaced }
}

/** The verdict of all of a review's `Verdict:` lines: none without one; unrecognized when two disagree. */
function verdictOfLines(lines: ReviewLines): VerdictRead['verdict'] {
	const read = [...lines.opening, ...lines.below]
		.filter(function isVerdict(line) {
			return line.key === REVIEW_VERDICT_KEY
		})
		.map(function readValue(line) {
			return verdictOfValue(line.value)
		})
	const last = read.at(-1)
	if (last === undefined) return undefined
	const disagree = read.some(function differs(line) {
		return line.word !== last.word
	})
	if (disagree) return { word: 'unrecognized', written: VERDICT_DISAGREE, cause: 'disagree' }
	return last.word === 'unrecognized' ? { ...last, cause: 'word' } : last
}

/** A line's key (emphasis stripped around it, lower case) and its value (every emphasis character removed, trimmed). */
function keyValueOf(line: string): ReviewKeyValue | undefined {
	const bare = line.replace(REVIEW_LEADING_EMPHASIS, '')
	const colon = bare.indexOf(':')
	if (colon < 0) return undefined
	return {
		key: bare.slice(0, colon).replace(REVIEW_TRAILING_EMPHASIS, '').trim().toLowerCase(),
		value: bare
			.slice(colon + 1)
			.replace(REVIEW_EMPHASIS, '')
			.trim(),
	}
}

/** The hash prefix a `Design:` value names, lower case: a hex run of 12 to 64 that no letter or digit follows. */
function hashPrefixOf(value: string): string | undefined {
	const run = REVIEW_HEX_RUN.exec(value)?.[0]
	const { shortest, longest } = REVIEW_HASH_LENGTHS
	if (run === undefined || run.length < shortest || run.length > longest) return undefined
	const next = value.charAt(run.length)
	return next !== '' && REVIEW_HASH_SPOILER.test(next) ? undefined : run.toLowerCase()
}

/** A `Verdict:` value read: READY (alone or before notes, a stop or a dash), NOT READY, or anything else. */
function verdictOfValue(value: string): { word: VerdictWord; written: string } {
	const written = value.slice(0, VERDICT_SHOWN_LENGTH)
	if (value.startsWith(VERDICT_NOT_READY)) return { word: 'not-ready', written }
	const after = value.slice(VERDICT_READY.length).trimStart()
	const followed = value === VERDICT_READY || VERDICT_READY_FOLLOWERS.includes(after.charAt(0))
	return { word: value.startsWith(VERDICT_READY) && followed ? 'ready' : 'unrecognized', written }
}

/** The files, each real path once, the first kept. */
function uniqueByFile(files: readonly VerdictFile[]): VerdictFile[] {
	const seen = new Set<string>()
	return files.filter(function firstOfItsPath(file) {
		if (seen.has(file.file)) return false
		seen.add(file.file)
		return true
	})
}

function fileOf(file: VerdictFile): string {
	return file.file
}

function hashOf(file: VerdictFile): string {
	return file.hash
}

function nameOf(file: VerdictFile): string {
	return file.name
}
