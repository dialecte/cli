import { lstatSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'

import { realPathOf, realPathThroughAncestors } from './file-system.ts'
import { tryReadGit } from './git.ts'
import { fillMessage } from './knowledge/standard/fill-message.ts'
import {
	BACKSLASH,
	CURRENT_SEGMENT,
	LEADING_CURRENT_FOLDER_PATTERN,
	OUTSIDE_THE_PACKAGE,
	PACKAGE_ITSELF,
	PACKAGE_PATH_REFUSALS,
	PARENT_SEGMENT,
	PATH_SEPARATOR,
	REPEATED_SLASHES_PATTERN,
} from './package-path.constants.ts'
import { packagePathOf } from './rules/import-reading.ts'
import { CASE_ARGUMENT_SEPARATOR } from './tdd/tdd.constants.ts'

import type {
	ReadFilePartParams,
	ReadWrittenParams,
	RootedPath,
	TopReading,
	WrittenPathAnswer,
} from './package-path.types.ts'

/** A written word as the package path it names, or why it names none. */
export function readWrittenPath(params: ReadWrittenParams): WrittenPathAnswer {
	return readFilePart({ ...params, shown: params.written })
}

/** The same for a case word `file::name [project]`: only the file part is read; the name and project untouched. */
export function readWrittenCase(params: ReadWrittenParams): WrittenPathAnswer {
	const { file, rest } = splitCaseWord(params.written)
	const answer = readFilePart({ ...params, written: file, shown: params.written })
	return 'path' in answer ? { path: `${answer.path}${rest}` } : answer
}

/** The package's path from the repository top: no trailing `/`, `''` at the top or outside git. */
export function readPackagePrefix(params: { root: string }): string {
	const prefix = tryReadGit({ root: params.root, args: ['rev-parse', '--show-prefix'] })?.trim()
	return (prefix ?? '').replace(/\/+$/, '')
}

/** Textual clean-up only: `//` collapsed, `.` segments and a trailing `/` dropped. */
export function cleanPackagePath(path: string): string {
	const segments = path
		.replace(REPEATED_SLASHES_PATTERN, PATH_SEPARATOR)
		.split(PATH_SEPARATOR)
		.filter((segment) => segment !== '' && segment !== CURRENT_SEGMENT)
	const body = segments.join(PATH_SEPARATOR)
	return isAbsolute(path) ? `${PATH_SEPARATOR}${body}` : body
}

/** Already canonical: not empty, not absolute, no empty, `.` or `..` segment, no trailing `/`, no backslash. */
export function isPackagePath(path: string): boolean {
	return (
		path !== '' &&
		!isAbsolute(path) &&
		!path.includes(BACKSLASH) &&
		!path
			.split(PATH_SEPARATOR)
			.some(
				(segment) => segment === '' || segment === CURRENT_SEGMENT || segment === PARENT_SEGMENT,
			)
	)
}

// dialecte-allow duplicate-read: rewrites the entry text with its file part cleaned; the others parse an entry into a case or search a list
/**
 * The file part of a case entry cleaned; the name and project untouched. For entries already stored. It differs from
 * `caseOfEntry` (which parses the entry into file, name and project, and never writes it back): this one returns the
 * entry text, whole, with only the file part rewritten.
 */
export function cleanCaseEntry(entry: string): string {
	const { file, rest } = splitCaseWord(entry)
	return `${cleanPackagePath(file)}${rest}`
}

/** The file part of a word: the part before the first case separator, the whole word when it holds none. */
export function filePartOf(word: string): string {
	return splitCaseWord(word).file
}

/**
 * A case word split on its FIRST separator: the file part, and the rest (the separator, the name and the project)
 * or `''` when the word holds no separator.
 */
function splitCaseWord(word: string): { file: string; rest: string } {
	const at = word.indexOf(CASE_ARGUMENT_SEPARATOR)
	return at === -1 ? { file: word, rest: '' } : { file: word.slice(0, at), rest: word.slice(at) }
}

/** The reading order of design 3.2 on one file part; the refusals name `shown`. */
function readFilePart(params: ReadFilePartParams): WrittenPathAnswer {
	const { root, written } = params
	if (written.trim() === '') return refusalOf({ ...params, key: 'empty' })
	if (sep === PATH_SEPARATOR && written.includes(BACKSLASH))
		return refusalOf({ ...params, key: 'notAPath' })
	if (isAbsolute(written)) return readPair({ ...params, pair: absolutePairOf({ root, written }) })
	const fromTop = readFromTop({ ...params, cleaned: cleanPackagePath(written) })
	if (fromTop !== undefined) return fromTop
	return readPair({ ...params, pair: { root, path: resolve(root, written) } })
}

/** The pair of an absolute word: as it is when inside the package, else both sides with their links resolved. */
function absolutePairOf(params: { root: string; written: string }): RootedPath {
	const { root, written } = params
	const inside = relative(root, written)
	return leavesRoot(inside)
		? { root: realPathOf(root), path: realPathThroughAncestors(written) }
		: { root, path: written }
}

/**
 * The answer when the word is read from the repository top (step 4), undefined when it is read from the package
 * root: the word is relative, does not start with `./`, and starts with the package path's first segment.
 */
function readFromTop(
	params: ReadFilePartParams & { cleaned: string },
): WrittenPathAnswer | undefined {
	const { root, prefix, written, cleaned } = params
	const first = prefix.split(PATH_SEPARATOR)[0]
	if (prefix === '' || LEADING_CURRENT_FOLDER_PATTERN.test(written)) return undefined
	if (cleaned.split(PATH_SEPARATOR)[0] !== first) return undefined
	const top = topReadingOf({ cleaned, prefix })
	const entryExists = lstatSync(join(root, first), { throwIfNoEntry: false }) !== undefined
	if (top === undefined && !entryExists) return refusalOf({ ...params, key: 'outside' })
	if (entryExists || top === undefined)
		return refusalOf({
			...params,
			key: 'ambiguous',
			reading: { fromPackage: cleaned, fromTop: top ?? OUTSIDE_THE_PACKAGE },
		})
	if (top === PACKAGE_ITSELF) return refusalOf({ ...params, key: 'notAPath' })
	return readPair({ ...params, pair: { root, path: join(root, top) } })
}

/** What the repository-top reading names: the rest after the prefix, the package itself, or undefined (outside). */
function topReadingOf(params: { cleaned: string; prefix: string }): string | undefined {
	const { cleaned, prefix } = params
	if (cleaned === prefix) return PACKAGE_ITSELF
	return cleaned.startsWith(`${prefix}${PATH_SEPARATOR}`)
		? cleaned.slice(prefix.length + 1)
		: undefined
}

/** Steps 6 and 7: the pair as a package path, or the refusal. */
function readPair(params: ReadFilePartParams & { pair: RootedPath }): WrittenPathAnswer {
	const { pair } = params
	const path = cleanPackagePath(packagePathOf({ root: pair.root, file: pair.path }))
	if (leavesRoot(path)) return refusalOf({ ...params, key: 'outside' })
	if (!isPackagePath(path)) return refusalOf({ ...params, key: 'notAPath' })
	return { path }
}

/** A relative path that leaves the folder it is read from: `..`, `../...` or absolute. */
function leavesRoot(path: string): boolean {
	return (
		path === PARENT_SEGMENT ||
		path.startsWith(`${PARENT_SEGMENT}${PATH_SEPARATOR}`) ||
		isAbsolute(path)
	)
}

/** The refusal line of `key`, naming the word as shown. */
function refusalOf(
	params: ReadFilePartParams & { key: keyof typeof PACKAGE_PATH_REFUSALS; reading?: TopReading },
): { refusal: string } {
	const { shown, root, key, reading } = params
	const values = {
		written: shown,
		root,
		fromPackage: reading?.fromPackage ?? '',
		fromTop: reading?.fromTop ?? '',
	}
	return { refusal: fillMessage({ template: PACKAGE_PATH_REFUSALS[key], values }) }
}
