/** Pure text helpers of the wiring checks (WIRING-1 D2): what a source text declares at the first column. */
import { posix } from 'node:path'

import {
	WIRING_BRACES_IMPORT_PATTERN,
	WIRING_DECLARATION_START,
	WIRING_EXPORT_LIST_PATTERN,
	WIRING_EXPORT_STAR_PATTERN,
	WIRING_LINE_END as LINE_END,
	WIRING_QUOTES,
	WIRING_SCRIPT_EXTENSION,
	WIRING_SPAN_END_PATTERN,
	WIRING_SPECIFIER_PATTERN,
	WIRING_TEMPLATE_QUOTE,
	WIRING_TYPED_EXTENSION,
} from './wiring.constants.ts'

/**
 * The text with every `//` comment, `/* *\/` comment and string or template literal replaced by spaces, newlines
 * kept (lines and offsets hold). One left-to-right scan; escapes are honoured; an unterminated quote is blanked to
 * the line end; a whole template literal is blanked, `${}` included; regex literals are not recognised.
 */
export function blankedCode(params: { text: string }): string {
	const { text } = params
	const characters = text.split('')
	let index = 0
	while (index < characters.length) {
		const end = literalEndOf({ text, index })
		if (end === undefined) {
			index += 1
			continue
		}
		for (let position = index; position < end; position += 1)
			if (characters[position] !== LINE_END) characters[position] = ' '
		index = end
	}
	return characters.join('')
}

/**
 * The span of the declaration of `name` at the first column, from its line to the next first-column declaration or
 * `export` (or the end); undefined when the text declares no such name. A comment, a string or an indented
 * declaration (a method) declares nothing.
 */
export function declarationSpanOf(params: { text: string; name: string }): string | undefined {
	const { text, name } = params
	const blanked = blankedCode({ text })
	const declaration = new RegExp(`^${WIRING_DECLARATION_START}${escapedOf(name)}(?![\\w$])`, 'm')
	const found = declaration.exec(blanked)
	if (found === null) return undefined
	const bodyStart = blanked.indexOf(LINE_END, found.index)
	if (bodyStart === -1) return text.slice(found.index)
	const next = blanked.slice(bodyStart + 1).split(LINE_END)
	let offset = bodyStart + 1
	for (const line of next) {
		if (WIRING_SPAN_END_PATTERN.test(line)) return text.slice(found.index, offset)
		offset += line.length + 1
	}
	return text.slice(found.index)
}

/** Whether the span uses `name` as an identifier: not a `.name` member access, not in a comment or a string. */
export function referencesName(params: { span: string; name: string }): boolean {
	const blanked = blankedCode({ text: params.span })
	return new RegExp(`(?<![\\w$.])${escapedOf(params.name)}(?![\\w$])`).test(blanked)
}

/**
 * Whether the text still declares or exports `name`: a declaration span, an export list naming it (`type name`,
 * `x as name`) or any `export *`. Read on blanked code.
 */
export function stillExports(params: { text: string; name: string }): boolean {
	const { text, name } = params
	if (declarationSpanOf({ text, name }) !== undefined) return true
	const blanked = blankedCode({ text })
	if (WIRING_EXPORT_STAR_PATTERN.test(blanked)) return true
	return [...blanked.matchAll(WIRING_EXPORT_LIST_PATTERN)].some((found) =>
		found[1].split(',').some(function namesIt(item) {
			const words = item
				.trim()
				.replace(/^type\s+/, '')
				.split(/\s+as\s+/)
			return words[words.length - 1] === name
		}),
	)
}

/**
 * Whether the text, found at `file`, has a braces import of `name` (by its exported name, `x as y` included) from a
 * relative specifier resolving to `from`. Read on blanked code: a commented import links nothing. A default import
 * and a re-export link nothing.
 */
export function importsNameFrom(params: {
	text: string
	file: string
	name: string
	from: string
}): boolean {
	const { text, file, name, from } = params
	const blanked = blankedCode({ text })
	for (const found of blanked.matchAll(WIRING_BRACES_IMPORT_PATTERN)) {
		const specifier = WIRING_SPECIFIER_PATTERN.exec(
			text.slice(found.index + found[0].length).trimStart(),
		)?.[2]
		if (specifier === undefined || resolvedSpecifierOf({ file, specifier }) !== from) continue
		const exported = found[1].split(',').map(
			(item) =>
				item
					.trim()
					.replace(/^type\s+/, '')
					.split(/\s+as\s+/)[0],
		)
		if (exported.includes(name)) return true
	}
	return false
}

/** The path a relative specifier names from `file`'s folder (`.js` read as `.ts`, none as `.ts`); undefined for a package. */
function resolvedSpecifierOf(params: { file: string; specifier: string }): string | undefined {
	const { file, specifier } = params
	if (!specifier.startsWith('./') && !specifier.startsWith('../')) return undefined
	const resolved = posix.join(posix.dirname(file), specifier)
	if (resolved.endsWith(WIRING_SCRIPT_EXTENSION))
		return `${resolved.slice(0, -WIRING_SCRIPT_EXTENSION.length)}${WIRING_TYPED_EXTENSION}`
	return posix.extname(resolved) === '' ? `${resolved}${WIRING_TYPED_EXTENSION}` : resolved
}

/** Where the literal or comment opening at `index` ends (exclusive); undefined when none opens there. */
function literalEndOf(params: { text: string; index: number }): number | undefined {
	const { text, index } = params
	const character = text[index]
	const pair = text.slice(index, index + 2)
	if (pair === '//') return lineEndOf({ text, from: index })
	if (pair === '/*') {
		const close = text.indexOf('*/', index + 2)
		return close === -1 ? text.length : close + 2
	}
	if (character === WIRING_TEMPLATE_QUOTE) return quoteEndOf({ text, index, multiline: true })
	if ((WIRING_QUOTES as readonly string[]).includes(character))
		return quoteEndOf({ text, index, multiline: false })
	return undefined
}

/** The index of the line end at or after `from` (the text length when the last line has none). */
function lineEndOf(params: { text: string; from: number }): number {
	const end = params.text.indexOf(LINE_END, params.from)
	return end === -1 ? params.text.length : end
}

/** The end (exclusive) of the quote opened at `index`: past its closing quote, else the line end. */
function quoteEndOf(params: { text: string; index: number; multiline: boolean }): number {
	const { text, index, multiline } = params
	const quote = text[index]
	const limit = multiline ? text.length : lineEndOf({ text, from: index })
	for (let position = index + 1; position < limit; position += 1) {
		if (text[position] === '\\') position += 1
		else if (text[position] === quote) return position + 1
	}
	return lineEndOf({ text, from: index })
}

/** The name as a literal pattern. */
function escapedOf(name: string): string {
	return name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
