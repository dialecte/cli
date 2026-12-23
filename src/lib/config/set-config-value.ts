import { randomBytes } from 'node:crypto'
import {
	chmodSync,
	existsSync,
	lstatSync,
	mkdirSync,
	readFileSync,
	realpathSync,
	renameSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

import { errorReasonOf } from '../error-reason.ts'
import { danglingLinkOf, isLink } from '../file-system.ts'
import { isFileLevel } from './config-checks.ts'
import { CONFIG_SCHEMA_KEY, CONFIG_SCHEMA_VERSION } from './config.constants.ts'
import { readConfigText } from './read-config-file.ts'
import {
	CONFIG_FILE_HEADERS,
	CONFIG_PATH_SEPARATOR,
	CRLF,
	DANGLING_LINK_PROBLEM,
	DEFAULT_INDENT,
	FILE_MODE_MASK,
	LF,
	LOCAL_LINK_PROBLEM,
	NEW_FILE_MODE,
	TEMP_FILE_RANDOM_BYTES,
	TEMP_FILE_SUFFIX,
	YAML_WRITE_OPTIONS,
} from './set-config-value.constants.ts'

import { isCollection, isMap, isNode, isSeq, LineCounter, parseDocument } from 'yaml'

import type { ConfigFinding, SetConfigOutcome, WritableConfigFile } from './config.types.ts'
import type { Stats } from 'node:fs'
import type { Document } from 'yaml'

/** The text of a file the writer creates: its layer's header, then `schema: 1`. */
function newFileText(layer: WritableConfigFile): string {
	return `${CONFIG_FILE_HEADERS[layer]}${LF}${CONFIG_SCHEMA_KEY}: ${CONFIG_SCHEMA_VERSION}${LF}`
}

/** The 0-based column of a node's first character, when the parser gave it a range. */
function columnOf(params: { node: unknown; lineCounter: LineCounter }): number | undefined {
	if (!isNode(params.node) || params.node.range === undefined || params.node.range === null)
		return undefined
	return params.lineCounter.linePos(params.node.range[0]).col - 1
}

/**
 * The indent of a parsed file: the column of the first key of the first block mapping nested in the top-level
 * mapping, less that of its parent's key; the default (2) when there is none. Read from the parsed document, so a
 * block scalar's content (`note: |` then `    see: x`) never counts.
 */
function indentOf(params: { document: Document; lineCounter: LineCounter }): number {
	const { document, lineCounter } = params
	if (!isMap(document.contents) || document.contents.flow === true) return DEFAULT_INDENT
	for (const pair of document.contents.items) {
		const nested = pair.value
		if (!isMap(nested) || nested.flow === true || nested.items.length === 0) continue
		const parentColumn = columnOf({ node: pair.key, lineCounter })
		const childColumn = columnOf({ node: nested.items[0].key, lineCounter })
		if (parentColumn === undefined || childColumn === undefined) continue
		if (childColumn > parentColumn) return childColumn - parentColumn
	}
	return DEFAULT_INDENT
}

/** True when `text` reads as YAML holding exactly `expected` (a splice that broke the file does not). */
function readsAs(params: { text: string; expected: unknown }): boolean {
	const document = parseDocument(params.text)
	return document.errors.length === 0 && isDeepStrictEqual(document.toJS(), params.expected)
}

/** `value` under the keys of `path`, outermost first (`['a', 'b']`, 1 -> `{ a: { b: 1 } }`). */
function nestedValueOf(params: { path: readonly string[]; value: unknown }): unknown {
	return params.path.reduceRight<unknown>((inner, key) => ({ [key]: inner }), params.value)
}

/** The shortest prefix of `path` holding something other than a mapping (a scalar, a list), if any. */
function blockingPrefixOf(params: {
	document: Document
	path: readonly string[]
}): string[] | undefined {
	for (let length = 1; length < params.path.length; length++) {
		const prefix = params.path.slice(0, length)
		const node = params.document.getIn(prefix, true)
		if (node !== undefined && !isMap(node)) return prefix
	}
	return undefined
}

/**
 * The style of a new collection at `path`: that of the first collection of its kind (a list, a mapping) beside it in
 * its parent mapping (`fast: [a]` -> a new `full` list in flow too); block when none is.
 */
function siblingFlowOf(params: {
	document: Document
	path: readonly string[]
	list: boolean
}): boolean {
	const parent =
		params.path.length === 1
			? params.document.contents
			: params.document.getIn(params.path.slice(0, -1), true)
	if (!isMap(parent)) return false
	const sibling = parent.items
		.map((pair) => pair.value)
		.find((node) => (params.list ? isSeq(node) : isMap(node)))
	return isCollection(sibling) ? sibling.flow === true : false
}

/**
 * `value` set at `path` of the document: a scalar written into the existing scalar (its comments kept), a collection
 * as a new node in the style of the one it replaces (flow stays flow, the comments carried over), else of a sibling
 * of its kind; a path through a scalar or a list replaces it from there.
 */
function setValueIn(params: { document: Document; path: readonly string[]; value: unknown }): void {
	const { document, path, value } = params
	const blocking = blockingPrefixOf({ document, path })
	if (blocking !== undefined) {
		const rest = path.slice(blocking.length)
		document.setIn(blocking, document.createNode(nestedValueOf({ path: rest, value })))
		return
	}
	if (typeof value !== 'object' || value === null) {
		document.setIn(path, value)
		return
	}
	const previous = document.getIn(path, true)
	const flow = isCollection(previous)
		? previous.flow === true
		: siblingFlowOf({ document, path, list: Array.isArray(value) })
	const node = document.createNode(value, { flow })
	if (isCollection(previous)) {
		node.comment = previous.comment
		node.commentBefore = previous.commentBefore
	}
	document.setIn(path, node)
}

/** The number of leading entries two lists share, at most `limit`. */
function sharedPrefixLength(params: {
	left: readonly string[]
	right: readonly string[]
	limit: number
}): number {
	let length = 0
	while (length < params.limit && params.left[length] === params.right[length]) length++
	return length
}

/**
 * The original text with only the lines the edit changed replaced: the renderings before and after the edit are
 * compared, the lines they share at the start and at the end are taken from the original bytes (the printer
 * normalizes some forms, `{ a: 1 }` -> `{a: 1}`, which must not touch an untouched line). When the printer does not
 * keep the original's lines one for one, the rendering after the edit is the text.
 */
function splicedText(params: { original: string; before: string; after: string }): string {
	const original = params.original.split(LF)
	const before = params.before.split(LF)
	const after = params.after.split(LF)
	if (before.length !== original.length) return params.after
	const limit = Math.min(before.length, after.length)
	const head = sharedPrefixLength({ left: before, right: after, limit })
	const tail = sharedPrefixLength({
		left: [...before].reverse(),
		right: [...after].reverse(),
		limit: limit - head,
	})
	return [
		...original.slice(0, head),
		...after.slice(head, after.length - tail),
		...original.slice(original.length - tail),
	].join(LF)
}

/**
 * Writes `text` to `file` through a temporary file beside it, renamed in place; a write that throws removes the
 * temporary file and rethrows. Layer `local` never follows a link: the rename replaces whatever is at the path (a link
 * included) and the mode copied is the path's own (`lstat`, none for a link: the new file keeps 0o600), so a swap into
 * a link after the checks cannot redirect the write. Layer `personal` follows a link: its target is written, with its
 * mode kept. A new file gets 0o600.
 */
function writeInPlace(params: { file: string; layer: WritableConfigFile; text: string }): void {
	const follows = params.layer !== 'local'
	const target = follows && existsSync(params.file) ? realpathSync(params.file) : params.file
	const folder = dirname(target)
	mkdirSync(folder, { recursive: true })
	const suffix = randomBytes(TEMP_FILE_RANDOM_BYTES).toString('hex')
	const temp = join(folder, `${basename(target)}.${process.pid}-${suffix}${TEMP_FILE_SUFFIX}`)
	try {
		writeFileSync(temp, params.text, { mode: NEW_FILE_MODE, flag: 'wx' })
		const existing = lstatOf(target)
		if (existing !== undefined && !existing.isSymbolicLink())
			chmodSync(temp, existing.mode & FILE_MODE_MASK)
		renameSync(temp, target)
	} catch (error) {
		rmSync(temp, { force: true })
		throw error
	}
}

/** The path's own stats (a link's, not its target's), or undefined when nothing is there. */
function lstatOf(path: string): Stats | undefined {
	try {
		return lstatSync(path)
	} catch {
		return undefined
	}
}

/** The finding that refuses a link to the writer (any link at the local path, a link to nothing elsewhere), if any. */
function linkRefusalOf(params: {
	file: string
	layer: WritableConfigFile
}): ConfigFinding | undefined {
	const { file } = params
	if (params.layer === 'local' && isLink(file))
		return { file, line: 0, problem: LOCAL_LINK_PROBLEM }
	if (danglingLinkOf(file) !== undefined) return { file, line: 0, problem: DANGLING_LINK_PROBLEM }
	return undefined
}

/** The text of the file at `file` (read once), undefined when nothing is there, or the reason it cannot be read. */
function textOf(file: string): { text: string } | { reason: string } | undefined {
	try {
		return { text: readFileSync(file, 'utf8') }
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined
		return { reason: errorReasonOf(error) }
	}
}

/** The finding that refuses the file to the writer (a link to nothing, or the reader's first file-level finding), if any. */
function refusalOf(params: {
	file: string
	layer: WritableConfigFile
	read: { text: string } | { reason: string } | undefined
}): ConfigFinding | undefined {
	const { file, read } = params
	if (read === undefined) return undefined
	if ('reason' in read) return { file, line: 0, problem: `cannot be read: ${read.reason}` }
	const result = readConfigText({ file, layer: params.layer, text: read.text })
	return result.missing ? undefined : result.findings.find(isFileLevel)
}

/**
 * Writes `value` at the dotted `path` of a config file, keeping the file's comments, blank lines, key order, indent
 * (read from the parsed document) and line ending (D23); when the spliced text would not read back as the edited
 * document, the whole rendering (in that indent) is written instead. A missing file is created (folders too) with its
 * header and `schema: 1`. A file `readConfigText` refuses, a link to nothing, or (layer `local`) any link, is answered
 * `{ refused }` with its first finding, the bytes and the link left as they are (never a throw on content). The refusal
 * of a local link is up front. The file is read once: the bytes judged are the bytes edited. The write itself never
 * follows a link at the local path (the rename replaces it), so a swap after the checks cannot redirect it. The file is
 * replaced through a renamed temporary file (`writeInPlace`).
 */
export function setConfigValue(params: {
	file: string
	layer: WritableConfigFile
	path: string
	value: unknown
}): SetConfigOutcome {
	const { file } = params
	const linked = linkRefusalOf({ file, layer: params.layer })
	if (linked !== undefined) return { refused: linked }
	const read = textOf(file)
	const refused = refusalOf({ file, layer: params.layer, read })
	if (refused !== undefined) return { refused }
	const text = read !== undefined && 'text' in read ? read.text : newFileText(params.layer)
	const crlf = text.includes(CRLF)
	const original = crlf ? text.replaceAll(CRLF, LF) : text
	const lineCounter = new LineCounter()
	const document = parseDocument(original, { lineCounter })
	const options = { ...YAML_WRITE_OPTIONS, indent: indentOf({ document, lineCounter }) }
	const before = document.toString(options)
	setValueIn({ document, path: params.path.split(CONFIG_PATH_SEPARATOR), value: params.value })
	const after = document.toString(options)
	const spliced = splicedText({ original, before, after })
	const written = readsAs({ text: spliced, expected: document.toJS() }) ? spliced : after
	writeInPlace({ file, layer: params.layer, text: crlf ? written.replaceAll(LF, CRLF) : written })
	return { written: true }
}
