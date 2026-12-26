/**
 * Whether pytest collects a file of the package as a test module, decided as its discovery decides it (pytest 8 and
 * 9), from the file's pytest folder and the configuration it holds (`resolvePytestConfig`):
 * - discovery starts at each `testpaths` entry (relative to the folder, a glob as Python's `glob` reads it), or at
 *   the folder itself when none is declared or none names a path that exists;
 * - below a start, it never enters a folder `norecursedirs` matches, a virtual environment (`pyvenv.cfg`,
 *   `conda-meta/history`) or `__pycache__`;
 * - it collects a `.py` file `python_files` matches (by its name, or by its path when the pattern holds a `/`), and a
 *   `testpaths` entry naming the file itself whatever its name.
 * A conftest's `collect_ignore`, `collect_ignore_glob` or `pytest_ignore_collect` is code: the cli's pytest plugin
 * applies it in a run, where such a file reports no module.
 */
import { existsSync, globSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path'

import { resolvePytestConfig } from './package-python.ts'
import {
	GLOB_MAGIC_PATTERN,
	PYTHON_CACHE_FOLDER,
	PYTHON_FILE_PATTERN,
	VIRTUAL_ENVIRONMENT_MARKERS,
} from './tdd.constants.ts'

/** The file (relative to the package root) is a test module pytest collects from its pytest folder. */
export function isPytestTestFile(params: { root: string; file: string }): boolean {
	if (!PYTHON_FILE_PATTERN.test(params.file)) return false
	const { folder, config } = resolvePytestConfig(params)
	const path = resolve(params.root, params.file)
	const starts = discoveryStarts({ folder, testpaths: config.testpaths, path })
	return starts.some(
		(start) =>
			start === path ||
			(config.pythonFiles.some((pattern) => matchesPathPattern({ pattern, path })) &&
				!holdsSkippedFolder({ start, path, patterns: config.norecursedirs })),
	)
}

/**
 * Where discovery starts that holds the file (itself included): the `testpaths` entries that name it or a folder
 * above it; the pytest folder when no entry names a path that exists. Empty: discovery never reaches the file.
 */
function discoveryStarts(params: {
	folder: string
	testpaths: readonly string[]
	path: string
}): string[] {
	const { folder, path } = params
	let anyFound = false
	const starts: string[] = []
	for (const entry of params.testpaths) {
		const absolute = resolve(folder, entry)
		if (!GLOB_MAGIC_PATTERN.test(entry)) {
			if (!existsSync(absolute)) continue
			anyFound = true
			if (isAtOrBelow({ path, folder: absolute })) starts.push(absolute)
			continue
		}
		const matched = ancestorsOf(path).filter((candidate) =>
			matchesGlobPath({ glob: absolute, path: candidate }),
		)
		starts.push(...matched)
		if (matched.length > 0 || globSync(entry, { cwd: folder }).length > 0) anyFound = true
	}
	return anyFound ? starts : [folder]
}

/** The path and every folder above it. */
function ancestorsOf(path: string): string[] {
	const found = [path]
	for (let folder = dirname(path); folder !== dirname(folder); folder = dirname(folder))
		found.push(folder)
	return found
}

function isAtOrBelow(params: { path: string; folder: string }): boolean {
	return params.path === params.folder || params.path.startsWith(`${params.folder}${sep}`)
}

/**
 * A folder between the start (left out) and the file that discovery does not enter: `__pycache__`, a virtual
 * environment, or one a `norecursedirs` pattern matches.
 */
function holdsSkippedFolder(params: {
	start: string
	path: string
	patterns: readonly string[]
}): boolean {
	for (
		let folder = dirname(params.path);
		folder !== params.start && isAtOrBelow({ path: folder, folder: params.start });
		folder = dirname(folder)
	) {
		if (basename(folder) === PYTHON_CACHE_FOLDER) return true
		if (VIRTUAL_ENVIRONMENT_MARKERS.some((marker) => existsSync(join(folder, ...marker))))
			return true
		if (params.patterns.some((pattern) => matchesPathPattern({ pattern, path: folder })))
			return true
	}
	return false
}

/**
 * pytest's `fnmatch_ex`: a pattern with no `/` matches the last name of the path, one with a `/` the whole path
 * (a relative one anywhere at its end); `*` crosses `/` as Python's `fnmatch` lets it.
 */
function matchesPathPattern(params: { pattern: string; path: string }): boolean {
	const { pattern, path } = params
	if (!pattern.includes('/')) return fnmatchExpression(pattern).test(basename(path))
	const whole = isAbsolute(pattern) ? pattern : `*/${pattern}`
	return fnmatchExpression(whole).test(path.split(sep).join('/'))
}

/** Python's `fnmatch.translate`: `*` any characters, `?` one, `[...]` a set (`[!...]` its complement). */
function fnmatchExpression(pattern: string): RegExp {
	return new RegExp(`^${patternSource({ pattern, star: '.*', anyCharacter: '.' })}$`, 'su')
}

/**
 * The glob matches the path as Python's `glob` matches it: part by part, `*` and `?` within a part, a part starting
 * with `.` only by a pattern part starting with `.`, `**` any number of parts.
 */
function matchesGlobPath(params: { glob: string; path: string }): boolean {
	const globParts = params.glob.split(sep).filter(Boolean)
	const pathParts = params.path.split(sep).filter(Boolean)
	return matchParts({ globParts, pathParts })
}

function matchParts(params: { globParts: string[]; pathParts: string[] }): boolean {
	const [glob, ...globRest] = params.globParts
	const [part, ...pathRest] = params.pathParts
	if (glob === undefined) return part === undefined
	if (glob === '**')
		return (
			matchParts({ globParts: globRest, pathParts: params.pathParts }) ||
			(part !== undefined &&
				!part.startsWith('.') &&
				matchParts({ globParts: params.globParts, pathParts: pathRest }))
		)
	if (part === undefined) return false
	if (part.startsWith('.') && !glob.startsWith('.') && GLOB_MAGIC_PATTERN.test(glob)) return false
	const expression = new RegExp(
		`^${patternSource({ pattern: glob, star: '[^/]*', anyCharacter: '[^/]' })}$`,
		'su',
	)
	return expression.test(part) && matchParts({ globParts: globRest, pathParts: pathRest })
}

/** A pattern's regular expression source (read with the `u` flag): `*`, `?` and `[...]` as given, every other character itself. */
function patternSource(params: { pattern: string; star: string; anyCharacter: string }): string {
	// by code point, so a set holding a character past the first plane compares whole characters
	const characters = [...params.pattern]
	let source = ''
	for (let index = 0; index < characters.length; index++) {
		const character = characters[index] as string
		if (character === '*') source += params.star
		else if (character === '?') source += params.anyCharacter
		else if (character === '[') {
			let end = index + 1
			if (characters[end] === '!') end++
			if (characters[end] === ']') end++
			while (end < characters.length && characters[end] !== ']') end++
			if (end >= characters.length) source += '\\['
			else {
				const set = characters.slice(index + 1, end)
				source += setSource({ set, anyCharacter: params.anyCharacter })
				index = end
			}
		} else source += character.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
	}
	return source
}

/**
 * A set's source as CPython's `fnmatch.translate` reads it: a range written backwards is dropped, a set left empty
 * matches nothing (its complement any character), and every member is escaped.
 */
function setSource(params: { set: string[]; anyCharacter: string }): string {
	const { set } = params
	const chunks = set.includes('-') ? rangeChunksOf(set) : [set]
	const members = chunks.map((chunk) => chunk.join('').replace(/[\\\]^[-]/g, '\\$&')).join('-')
	if (members === '') return '(?!)'
	if (members === '!') return params.anyCharacter
	return members.startsWith('!') ? `[^${members.slice(1)}]` : `[${members}]`
}

/** The set split at its range hyphens, a range written backwards merged away. */
function rangeChunksOf(set: string[]): string[][] {
	const chunks: string[][] = []
	let start = 0
	let from = set[0] === '!' ? 2 : 1
	for (let hyphen = set.indexOf('-', from); hyphen >= 0; hyphen = set.indexOf('-', from)) {
		chunks.push(set.slice(start, hyphen))
		start = hyphen + 1
		from = hyphen + 3
	}
	const last = set.slice(start)
	if (last.length > 0) chunks.push(last)
	else chunks.at(-1)?.push('-')
	for (let index = chunks.length - 1; index > 0; index--) {
		const before = chunks[index - 1] as string[]
		const after = chunks[index] as string[]
		if (codeOf(before.at(-1)) > codeOf(after[0])) {
			chunks[index - 1] = [...before.slice(0, -1), ...after.slice(1)]
			chunks.splice(index, 1)
		}
	}
	return chunks
}

function codeOf(character: string | undefined): number {
	return character?.codePointAt(0) ?? 0
}
