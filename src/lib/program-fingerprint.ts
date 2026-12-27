/**
 * What git and npm load in a worktree, as one map of printable names and digests: the git settings, the hooks
 * and `.npmrc`. It reads what is loaded, by the path git uses, so a change made through a link or another case
 * shows. No value of a setting and no content of a file leaves this module.
 */
import { createHash } from 'node:crypto'
import { lstatSync, readdirSync, readFileSync, readlinkSync, realpathSync, statSync } from 'node:fs'
import { isAbsolute, join, dirname, sep } from 'node:path'

import { HUSKY_RUNNER_FILE } from './git-hooks.constants.ts'
import { readHooksFolder } from './git-hooks.ts'
import { readGit } from './git.ts'
import { escapeControlCharacters } from './print/print.ts'
import {
	HIDDEN_SUBSECTION,
	HOOKS_ENTRY_LIMIT,
	NOT_THERE_CODES,
	NPM_SETTINGS_FILE,
	PRINTABLE_SUBSECTION_PATTERN,
	UNCOMPARED_BRANCH_SETTINGS,
	UNSET_GIT_CONFIG_ENVIRONMENT,
} from './program-fingerprint.constants.ts'

/** What git and npm load in a worktree, as one map of printable names and digests. */
export function programFingerprintOf(params: { worktree: string }): ReadonlyMap<string, string> {
	const { worktree } = params
	return new Map([
		...settingDigestsOf({ worktree }),
		...hookDigestsOf({ worktree }),
		[NPM_SETTINGS_FILE, entryDigestOf({ path: join(worktree, NPM_SETTINGS_FILE) })],
	])
}

/**
 * Every setting git resolves in the worktree, less the uncompared ones, by printed name: the keys that share a
 * name share a digest, over their raw keys and values in git's order.
 */
function settingDigestsOf(params: { worktree: string }): [string, string][] {
	const listed = readGit({
		root: params.worktree,
		args: ['config', '--list', '-z'],
		environment: UNSET_GIT_CONFIG_ENVIRONMENT,
	})
	const settings = new Map<string, [string, string | null][]>()
	for (const entry of listed.split('\0').filter(Boolean)) {
		const lineFeed = entry.indexOf('\n')
		// no line feed is a key with no value, which is not an empty value
		const key = lineFeed === -1 ? entry : entry.slice(0, lineFeed)
		const value = lineFeed === -1 ? null : entry.slice(lineFeed + 1)
		const name = settingNameOf({ key })
		if (name === undefined) continue
		settings.set(name, [...(settings.get(name) ?? []), [key, value]])
	}
	return [...settings].map(([name, entries]) => [name, digestOf(JSON.stringify(entries))])
}

/** The printed name of a setting's key, `<section>.<subsection>.<last>`; undefined for one never compared. */
function settingNameOf(params: { key: string }): string | undefined {
	const { key } = params
	const first = key.indexOf('.')
	const final = key.lastIndexOf('.')
	const section = key.slice(0, first)
	const last = key.slice(final + 1)
	if (first === final) return `git setting ${section}.${last}`
	if (section === 'branch' && UNCOMPARED_BRANCH_SETTINGS.has(last)) return undefined
	const subsection = key.slice(first + 1, final)
	const printed = PRINTABLE_SUBSECTION_PATTERN.test(subsection) ? subsection : HIDDEN_SUBSECTION
	return `git setting ${section}.${printed}.${last}`
}

/**
 * The hooks folder, every entry under it and, in husky's layout, the script each of its wrappers runs, one
 * folder up.
 */
function hookDigestsOf(params: { worktree: string }): [string, string][] {
	const folder = reachedHooksFolderOf(params)
	const realPath = whenThere(() => realpathSync.native(folder))
	const own: [string, string] = [
		'hooks folder',
		digestOf(JSON.stringify(realPath === undefined ? 'missing' : [folder, realPath])),
	]
	if (realPath === undefined || !statSync(folder).isDirectory()) return [own]
	const names = readdirSync(folder)
	const { entries } = walkedDigestsOf({ folder, names, under: '', above: [realPath], met: 0 })
	const husky = whenThere(() => statSync(childPathOf({ folder, name: HUSKY_RUNNER_FILE })))
	if (!husky?.isFile()) return [own, ...entries]
	const scripts = names.map(function scriptDigestOf(name): [string, string] {
		const path = childPathOf({ folder: dirname(folder), name })
		return [printableNameOf(`hook script ${name}`), entryDigestOf({ path })]
	})
	return [own, ...entries, ...scripts]
}

/**
 * The hooks folder by the path git reaches it: a relative `core.hooksPath` is left unnormalized, so a `..`
 * after a link leads where the file system takes it.
 */
function reachedHooksFolderOf(params: { worktree: string }): string {
	const { worktree } = params
	const { configured, folder } = readHooksFolder(worktree)
	if (configured === undefined || isAbsolute(configured)) return folder
	return childPathOf({ folder: worktree, name: configured })
}

/** `name` under `folder`, neither normalized (`join` would drop a `..` and the link before it). */
function childPathOf(params: { folder: string; name: string }): string {
	return `${params.folder}${sep}${params.name}`
}

/**
 * The entries of a folder and of the folders under it, links followed, and how many the whole walk has met; a
 * folder met again on its own way down is recorded as a loop and not walked. Throws past the bound.
 */
function walkedDigestsOf(params: {
	folder: string
	names: string[]
	/** The path of the folder under the hooks folder, ending in `/`; empty for the hooks folder. */
	under: string
	/** The real paths of the folder and of the folders above it, up to the hooks folder. */
	above: string[]
	/** The entries the walk met before those of this folder. */
	met: number
}): { entries: [string, string][]; met: number } {
	const { folder, names, under, above } = params
	const met = params.met + names.length
	if (met > HOOKS_ENTRY_LIMIT)
		throw new Error(`the hooks folder holds more than ${HOOKS_ENTRY_LIMIT} entries`)
	return names.reduce(
		function digestsUnder(walked, name): { entries: [string, string][]; met: number } {
			const path = childPathOf({ folder, name })
			const realPath = whenThere(() => realpathSync.native(path))
			const isFolder = whenThere(() => statSync(path))?.isDirectory() === true
			const loop = isFolder && realPath !== undefined && above.includes(realPath)
			const own: [string, string] = [
				printableNameOf(`hook ${under}${name}`),
				entryDigestOf({ path, loop }),
			]
			const entries = [...walked.entries, own]
			if (!isFolder || loop || realPath === undefined) return { entries, met: walked.met }
			const nested = walkedDigestsOf({
				folder: path,
				names: readdirSync(path),
				under: `${under}${name}/`,
				above: [...above, realPath],
				met: walked.met,
			})
			return { entries: [...entries, ...nested.entries], met: nested.met }
		},
		{ entries: [] as [string, string][], met },
	)
}

/**
 * The digest of one path: its kind, whether it is executable, its bytes, its target text when it is a link and
 * its real path. Only a regular file is opened: a pipe would block.
 */
function entryDigestOf(params: { path: string; loop?: boolean }): string {
	const { path, loop } = params
	const own = whenThere(() => lstatSync(path))
	const status = whenThere(() => statSync(path))
	const isFile = status?.isFile() === true
	const kind = loop
		? 'loop'
		: status === undefined
			? 'missing'
			: isFile
				? 'file'
				: status.isDirectory()
					? 'folder'
					: 'other'
	return digestOf(
		JSON.stringify({
			kind,
			executable: status !== undefined && (status.mode & 0o111) !== 0,
			bytes: isFile ? digestOf(readFileSync(path)) : null,
			target: own?.isSymbolicLink() ? readlinkSync(path) : null,
			realPath: whenThere(() => realpathSync.native(path)) ?? null,
		}),
	)
}

/** What `read` answers, or undefined when there is nothing at its path; any other error is thrown. */
function whenThere<Value>(read: () => Value): Value | undefined {
	try {
		return read()
	} catch (error) {
		if (NOT_THERE_CODES.has((error as NodeJS.ErrnoException).code ?? '')) return undefined
		throw error
	}
}

/** A name holding a file's path, safe to print. */
function printableNameOf(name: string): string {
	return escapeControlCharacters({ text: name })
}

function digestOf(content: string | Buffer): string {
	return createHash('sha256').update(content).digest('hex')
}
