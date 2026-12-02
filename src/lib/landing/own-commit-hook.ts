/**
 * The record of a lot's own commits, its git side (LA design, section 3.2): `lot start` writes the hook script and an
 * empty `own-commits.log` into the lot folder, then the three hooks in git's configuration (git 2.54 and later) that
 * run the script on every commit, merge and rewrite in the lot's worktree. An older git, an unreadable version or a
 * configuration that cannot be written leaves the lot unrecorded (read landed as before), with a note; never a refusal.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { GIT_READ_ENVIRONMENT } from '../git.constants.ts'
import { belowGitFloor, gitVersionOf, readGit, readGitVersion } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { pauseThisThread } from '../store/lot-records.ts'
import { replaceWhole } from '../store/publish.ts'
import {
	OWN_COMMIT_CONFIG_LOCKED,
	OWN_COMMIT_CONFIG_RETRIES,
	OWN_COMMIT_GIT_FLOOR,
	OWN_COMMIT_HOOK_COMMAND,
	OWN_COMMIT_HOOK_EVENTS,
	OWN_COMMIT_HOOK_FILE,
	OWN_COMMIT_HOOK_PREFIX,
	OWN_COMMIT_HOOK_SCRIPT,
	OWN_COMMIT_NOTES,
	OWN_COMMITS_FILE,
} from './own-commits.constants.ts'

import type { SynchronousPause } from '../store/store.types.ts'
import type {
	HookConfigEntries,
	OwnCommitHookSeams,
	OwnCommitInstall,
	WriteGitConfigFunction,
} from './own-commits.types.ts'

/**
 * The lot in `lotFolder` recorded from now on: its hook script and log written, the hooks in `root`'s configuration;
 * else why not, as `lot start`'s note.
 *
 * @intent record a lot's own commits at commit time
 * @internal
 */
export function installOwnCommitHook(params: {
	root: string
	lotFolder: string
	seams?: OwnCommitHookSeams
}): OwnCommitInstall {
	const { root, lotFolder } = params
	const seams = params.seams ?? {}
	const floorNote = gitFloorNoteOf({ root, readVersion: seams.readGitVersion ?? readGitVersion })
	if (floorNote !== undefined) return { recorded: false, note: floorNote }
	const created = writeHookFiles({ lotFolder })
	const failure = writeHookConfig({
		root,
		write: seams.writeGitConfig ?? writeGitConfig,
		pause: seams.pause ?? pauseThisThread,
	})
	if (failure === undefined) return { recorded: true }
	for (const path of created) rmSync(path, { force: true })
	const log = join(lotFolder, OWN_COMMITS_FILE)
	// a live log an earlier start made is kept: the lot stays recorded, its later commits are not
	if (existsSync(log))
		return {
			recorded: true,
			note: fillMessage({
				template: OWN_COMMIT_NOTES.configFailedKept,
				values: { reason: failure },
			}),
		}
	return {
		recorded: false,
		note: fillMessage({ template: OWN_COMMIT_NOTES.configFailed, values: { reason: failure } }),
	}
}

/** The note of a git that cannot record (older than the floor, or a version that does not read); undefined when it can. */
function gitFloorNoteOf(params: {
	root: string
	readVersion: (params: { root: string }) => string
}): string | undefined {
	let text: string
	try {
		text = params.readVersion({ root: params.root })
	} catch {
		text = ''
	}
	const version = gitVersionOf({ text })
	if (version === undefined)
		return fillMessage({
			template: OWN_COMMIT_NOTES.unreadableVersion,
			values: { line: text.trim() || 'nothing' },
		})
	if (belowGitFloor({ version, floor: OWN_COMMIT_GIT_FLOOR }))
		return fillMessage({
			template: OWN_COMMIT_NOTES.olderGit,
			values: { version: version.version },
		})
	return undefined
}

/** The script written whole and the log created only when absent; the paths this call created. */
function writeHookFiles(params: { lotFolder: string }): string[] {
	const script = join(params.lotFolder, OWN_COMMIT_HOOK_FILE)
	const log = join(params.lotFolder, OWN_COMMITS_FILE)
	const scriptExisted = existsSync(script)
	replaceWhole({ path: script, text: OWN_COMMIT_HOOK_SCRIPT })
	return [...(scriptExisted ? [] : [script]), ...(createdEmpty(log) ? [log] : [])]
}

/** `path` created empty when absent (never truncated); whether this call created it. */
function createdEmpty(path: string): boolean {
	try {
		writeFileSync(path, '', { flag: 'wx' })
		return true
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false
		throw error
	}
}

/**
 * The six hook entries in `root`'s configuration, only those missing or different written: per event its `.command`
 * first, its `.event` only once the `.command` reads back (an `.event` without its `.command` stops every commit). Why
 * it failed; undefined when every entry holds.
 */
function writeHookConfig(params: {
	root: string
	write: WriteGitConfigFunction
	pause: SynchronousPause
}): string | undefined {
	const { root } = params
	const read = readHookEntries({ root })
	if (typeof read === 'string') return read
	let entries = read
	const written: string[] = []
	for (const event of OWN_COMMIT_HOOK_EVENTS) {
		const commandKey = hookKeyOf({ event, part: 'command' })
		const eventKey = hookKeyOf({ event, part: 'event' })
		const command = fillMessage({ template: OWN_COMMIT_HOOK_COMMAND, values: { event } })
		if (!holdsOnly({ entries, key: commandKey, value: command })) {
			const failed = writeRetried({ ...params, key: commandKey, value: command })
			if (failed !== undefined) return undoOrphanEvents({ ...params, written, failure: failed })
			const reread = readHookEntries({ root })
			if (typeof reread === 'string')
				return undoOrphanEvents({ ...params, written, failure: reread })
			entries = reread
			if (!holdsOnly({ entries, key: commandKey, value: command }))
				return undoOrphanEvents({ ...params, written, failure: `${commandKey} does not read back` })
		}
		if (!holdsOnly({ entries, key: eventKey, value: event })) {
			written.push(eventKey)
			const failed = writeRetried({ ...params, key: eventKey, value: event })
			if (failed !== undefined) return undoOrphanEvents({ ...params, written, failure: failed })
		}
	}
	return undefined
}

/**
 * After a failed write: every `.event` this call wrote whose `.command` does not read back unset (by the write order
 * there is none; the guard keeps the repository able to commit whatever happened); `failure` returned.
 */
function undoOrphanEvents(params: {
	root: string
	write: WriteGitConfigFunction
	written: string[]
	failure: string
}): string {
	const entries = readHookEntries({ root: params.root })
	if (typeof entries === 'string') return params.failure
	for (const eventKey of params.written) {
		const commandKey = eventKey.replace(/\.event$/, '.command')
		if ((entries.get(commandKey) ?? []).length > 0) continue
		try {
			params.write({ root: params.root, key: eventKey, value: undefined })
		} catch {
			// the unset is best effort: the failure already names what went wrong
		}
	}
	return params.failure
}

/** One entry written, retried while git's configuration is locked by another writer; why it failed, else undefined. */
function writeRetried(params: {
	root: string
	write: WriteGitConfigFunction
	pause: SynchronousPause
	key: string
	value: string
}): string | undefined {
	const { tries, delayMs } = OWN_COMMIT_CONFIG_RETRIES
	for (let attempt = 1; ; attempt += 1) {
		try {
			params.write({ root: params.root, key: params.key, value: params.value })
			return undefined
		} catch (error) {
			const reason = (error as Error).message.trim()
			if (!reason.includes(OWN_COMMIT_CONFIG_LOCKED) || attempt >= tries) return reason
			params.pause(delayMs)
		}
	}
}

/**
 * The hook entries of `root`'s configuration, each key with its values; why they do not read. Git exits 1 with nothing
 * printed when no entry matches: no entries, not a failure.
 */
function readHookEntries(params: { root: string }): HookConfigEntries | string {
	const run = spawnSync('git', ['config', '--get-regexp', `^hook\\.${OWN_COMMIT_HOOK_PREFIX}`], {
		cwd: params.root,
		encoding: 'utf8',
		env: { ...process.env, ...GIT_READ_ENVIRONMENT },
	})
	if (run.error !== undefined) return run.error.message
	if (run.status === 1 && run.stdout.trim() === '') return new Map()
	if (run.status !== 0)
		return (run.stderr || run.stdout).trim() || `git config exited ${run.status}`
	const entries = new Map<string, string[]>()
	for (const line of run.stdout.split('\n').filter(Boolean)) {
		const space = line.indexOf(' ')
		const key = space === -1 ? line : line.slice(0, space)
		const value = space === -1 ? '' : line.slice(space + 1)
		entries.set(key, [...(entries.get(key) ?? []), value])
	}
	return entries
}

/** The key holds exactly `value` (once or repeated: a multi-valued key compared as a set). */
function holdsOnly(params: { entries: HookConfigEntries; key: string; value: string }): boolean {
	const values = params.entries.get(params.key) ?? []
	return values.length > 0 && values.every((value) => value === params.value)
}

/** `hook.dialecte-own-<event>.<part>`, as git prints it. */
function hookKeyOf(params: { event: string; part: 'command' | 'event' }): string {
	return `hook.${OWN_COMMIT_HOOK_PREFIX}${params.event}.${params.part}`
}

/** One entry of `root`'s configuration written (`--replace-all`) or unset (`--unset-all`); throws with git's message. */
function writeGitConfig(params: { root: string; key: string; value: string | undefined }): void {
	readGit({
		root: params.root,
		args:
			params.value === undefined
				? ['config', '--unset-all', params.key]
				: ['config', '--replace-all', params.key, params.value],
	})
}
