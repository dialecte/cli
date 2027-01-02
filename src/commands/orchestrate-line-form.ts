/**
 * The form of a person line (`lineFormOf`): `cd <absolute path> && <this cli> ...` and nothing else. The shape is
 * asked first; for a text without it the reasons only say why, so a case none of them names is still refused.
 */
import { existsSync } from 'node:fs'
import { isAbsolute, join, resolve } from 'node:path'

import { isFolder, realPathOf } from '../lib/file-system.ts'
import { findPackageFolder } from '../lib/find-package-folder.ts'
import { CLI_ENTRY } from '../lib/gate/scoped-tests.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { binOf } from '../lib/own-cli-command.ts'
import { readPackageJson } from '../lib/package-json.ts'
import { SHELL_PLAIN_WORD } from '../lib/shell-quote.constants.ts'
import { CLI_BIN, NPX_WORD } from '../lib/skills/cli-invocations.constants.ts'
import { npxRunsTheCli } from './orchestrate-line-npx.ts'
import {
	LINE_DOT_PARTS,
	LINE_EXPANSION_PATTERN,
	LINE_FORM_REASONS,
	LINE_HIDDEN_PATTERN,
	LINE_JOIN_OPERATOR,
	LINE_NODE_DEBUGGER_WORD,
	LINE_NODE_WORD,
	LINE_NOTE_CHARACTERS,
	LINE_NPX_OPTION,
	LINE_OPERATOR_PATTERN,
	LINE_PLACEHOLDER_PATTERN,
	LINE_QUOTE_INSIDE,
	LINE_SHAPE_PATTERN,
	LINE_START_PATTERN,
	LINE_WORDS_PATTERN,
} from './orchestrate-line-readiness.constants.ts'

import type { LineForm } from './orchestrate-line-readiness.types.ts'

export function lineFormOf(params: { text: string; cliFolder?: string }): LineForm {
	const { text } = params
	if (LINE_HIDDEN_PATTERN.test(text)) return { reason: LINE_FORM_REASONS.hidden }
	const shape = shapeOf({ text })
	if (shape === undefined) return { reason: reasonWithoutShapeOf({ text }) }
	const { folder, words } = shape
	if (!isAbsolute(folder)) return { reason: LINE_FORM_REASONS.noCd }
	const placeholder = placeholderOf({ texts: [folder, ...words] })
	if (placeholder !== undefined) return { reason: placeholder }
	if (folder.split('/').some((part) => LINE_DOT_PARTS.includes(part)))
		return { reason: LINE_FORM_REASONS.dotFolder }
	if (!isFolder(folder))
		return {
			reason: fillMessage({ template: LINE_FORM_REASONS.noFolder, values: { path: folder } }),
		}
	const realFolder = realPathOf(folder)
	const taken = cliWordCountOf({
		folder: realFolder,
		words,
		cliFolder: params.cliFolder ?? findPackageFolder(),
	})
	return taken === undefined
		? { reason: LINE_FORM_REASONS.notThisCli }
		: { folder: realFolder, words: words.slice(taken) }
}

/** The folder and the words after `&&` of a text of the shape, quotes taken off; undefined for any other text. */
function shapeOf(params: { text: string }): { folder: string; words: string[] } | undefined {
	const [, folderWord, rest] = LINE_SHAPE_PATTERN.exec(params.text) ?? []
	if (folderWord === undefined || rest === undefined) return undefined
	const folder = wordOf({ written: folderWord })
	const words = (rest.match(LINE_WORDS_PATTERN) ?? []).map((written) => wordOf({ written }))
	if (folder === undefined || !words.every((word) => word !== undefined)) return undefined
	return { folder, words }
}

/** A cut word as the shell reads it; undefined for a bare word that the shell may read as something else. */
function wordOf(params: { written: string }): string | undefined {
	const { written } = params
	if (written.startsWith("'")) return written.slice(1, -1).replaceAll(LINE_QUOTE_INSIDE, "'")
	if (written.startsWith('"')) return written.slice(1, -1)
	// zsh reads `=name` as the path of a program
	return SHELL_PLAIN_WORD.test(written) && !written.startsWith('=') ? written : undefined
}

/** Why a text without the shape is refused: the first reason that holds, else that it is not plain. */
function reasonWithoutShapeOf(params: { text: string }): string {
	const { text } = params
	const [, folderWord] = LINE_START_PATTERN.exec(text) ?? []
	const folder = folderWord === undefined ? undefined : wordOf({ written: folderWord })
	if (folder === undefined || !isAbsolute(folder)) return LINE_FORM_REASONS.noCd
	if (LINE_EXPANSION_PATTERN.test(unquotedOf({ text, keepsDoubleQuoted: true })))
		return LINE_FORM_REASONS.expanded
	const unquoted = unquotedOf({ text })
	if (LINE_OPERATOR_PATTERN.test(unquoted.replace(LINE_JOIN_OPERATOR, '')))
		return LINE_FORM_REASONS.manyCommands
	if ([...unquoted].some((character) => LINE_NOTE_CHARACTERS.includes(character)))
		return LINE_FORM_REASONS.note
	return placeholderOf({ texts: [text] }) ?? LINE_FORM_REASONS.notPlain
}

/** The refusal naming the first placeholder such as `<who>` of the texts; undefined when they hold none. */
function placeholderOf(params: { texts: readonly string[] }): string | undefined {
	const word = params.texts
		.map((text) => LINE_PLACEHOLDER_PATTERN.exec(text)?.[0])
		.find((found) => found !== undefined)
	return word === undefined
		? undefined
		: fillMessage({ template: LINE_FORM_REASONS.placeholder, values: { word } })
}

/**
 * The characters of the text outside quotes (with `keepsDoubleQuoted`, outside single quotes), as the shell reads
 * them: a backslash escapes the next character (inside double quotes too, never inside single quotes), which is left
 * out.
 */
function unquotedOf(params: { text: string; keepsDoubleQuoted?: boolean }): string {
	const { text, keepsDoubleQuoted = false } = params
	let quote: string | undefined
	let unquoted = ''
	for (let index = 0; index < text.length; index += 1) {
		const character = text[index] as string
		if (character === '\\' && quote !== "'") index += 1
		else if (quote !== undefined) {
			if (character === quote) quote = undefined
			else if (keepsDoubleQuoted && quote === '"') unquoted += character
		} else if (character === "'" || character === '"') quote = character
		else unquoted += character
	}
	return unquoted
}

/** How many of the words name the judging cli; undefined when they do not start with it. */
function cliWordCountOf(params: {
	folder: string
	words: readonly string[]
	cliFolder: string
}): number | undefined {
	const { folder, cliFolder } = params
	const [first, second, third] = params.words
	if (first === CLI_BIN) return 1
	if (first === NPX_WORD)
		return second === LINE_NPX_OPTION && third === CLI_BIN && npxRunsTheCli({ folder })
			? 3
			: undefined
	if (first !== LINE_NODE_WORD || second === undefined) return undefined
	if (second.startsWith('-') || second === LINE_NODE_DEBUGGER_WORD) return undefined
	return isCliFile({ file: resolve(folder, second), cliFolder }) ? 2 : undefined
}

/** Whether a file is, by real path, an entry of the judging cli: its package's bin or its source entry. */
function isCliFile(params: { file: string; cliFolder: string }): boolean {
	const { file, cliFolder } = params
	if (!existsSync(file)) return false
	const bin = binOf(readPackageJson(cliFolder))
	const entries = bin === undefined ? [CLI_ENTRY] : [bin, CLI_ENTRY]
	const real = realPathOf(file)
	return entries.some((entry) => realPathOf(join(cliFolder, entry)) === real)
}
