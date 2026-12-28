/**
 * The ignored entries of a worktree a skills sync owns, which go with it: the next sync would replace them unasked.
 * A manifest of the entry's own sync folder decides: it reads, so it goes; a link it lists and a copy it lists that
 * carries the marker go, a file added inside such a copy too, as the next sync would drop it; a station agent file the
 * claude manifest lists under a name a sync writes goes. Anything else is the user's own. Paths are matched segment by
 * segment, and a folder reached through a link owns nothing.
 */
import { lstatSync } from 'node:fs'
import { join } from 'node:path'

import { AGENT_SKILL_FOLDERS, MANIFEST_FILE } from '../skills/sync-skills.constants.ts'
import { isOwnedEntry, readSyncManifest } from '../skills/sync-skills.ts'
import {
	CLAUDE_AGENTS_FOLDER,
	STATION_AGENT_FILE_PATTERN,
} from '../stations/station-agents.constants.ts'

import type { SyncManifest } from '../skills/sync-skills.types.ts'
import type { IgnoredWalk } from './removable-ignored.types.ts'
import type { Stats } from 'node:fs'

/** Whether the entry at `path` (relative to the worktree, `status` its lstat) is a sync's to remove. */
export function isSyncOwned(params: { walk: IgnoredWalk; path: string; status: Stats }): boolean {
	const { walk, path, status } = params
	const segments = path.split('/')
	return (
		Object.values(AGENT_SKILL_FOLDERS).some(function ownsAsSkillsFolder(folder) {
			const rest = segmentsBelow({ segments, folder })
			if (!rest) return false
			const manifest = manifestOf({ walk, folder })
			if (!manifest) return false
			const [name, ...inside] = rest
			if (inside.length === 0 && name === MANIFEST_FILE) return status.isFile()
			return isListedSkill({
				entry: join(walk.worktree, folder, name),
				name,
				manifest,
				isInside: inside.length > 0,
			})
		}) || isListedStationAgent({ walk, segments, status })
	)
}

/** The segments of a path below `folder`; undefined when it does not lie below it. */
function segmentsBelow(params: {
	segments: readonly string[]
	folder: string
}): string[] | undefined {
	const { segments, folder } = params
	const parents = folder.split('/')
	const isBelow =
		segments.length > parents.length && parents.every((part, index) => segments[index] === part)
	return isBelow ? segments.slice(parents.length) : undefined
}

/**
 * A skill the manifest lists: the entry itself, a link or a copy carrying the marker; a path inside it only when it is
 * such a copy, a real folder (a link is never entered).
 */
function isListedSkill(params: {
	entry: string
	name: string
	manifest: SyncManifest
	isInside: boolean
}): boolean {
	const { entry, name, manifest, isInside } = params
	if (!manifest.installed.includes(name)) return false
	if (isInside && !isRealFolder(entry)) return false
	return isOwnedEntry({ path: entry, name, listedInManifest: true, sourcePath: undefined })
}

/** A file in the agents folder that the claude manifest lists under a name a sync writes. */
function isListedStationAgent(params: {
	walk: IgnoredWalk
	segments: readonly string[]
	status: Stats
}): boolean {
	const { walk, segments, status } = params
	const rest = segmentsBelow({ segments, folder: CLAUDE_AGENTS_FOLDER })
	if (rest?.length !== 1 || !status.isFile()) return false
	const [name] = rest
	if (!STATION_AGENT_FILE_PATTERN.test(name)) return false
	const manifest = manifestOf({ walk, folder: AGENT_SKILL_FOLDERS.claude })
	return manifest?.stationAgents?.includes(name) === true
}

/**
 * The manifest of a sync folder of the worktree; undefined, owning nothing, when the folder is reached through a link,
 * the manifest is not a file, or it does not read.
 */
function manifestOf(params: { walk: IgnoredWalk; folder: string }): SyncManifest | undefined {
	const { walk, folder } = params
	const parts = folder.split('/')
	const isReal = parts.every((_, index) =>
		isRealFolder(join(walk.worktree, ...parts.slice(0, index + 1))),
	)
	if (!isReal || !lstatOf(join(walk.worktree, folder, MANIFEST_FILE))?.isFile()) return undefined
	try {
		return readSyncManifest(join(walk.worktree, folder))
	} catch {
		// a manifest that does not read owns nothing
		return undefined
	}
}

function isRealFolder(path: string): boolean {
	return lstatOf(path)?.isDirectory() === true
}

/** What is at the path itself (a link not followed), or undefined when nothing is there or it cannot be read. */
function lstatOf(path: string): Stats | undefined {
	try {
		return lstatSync(path)
	} catch {
		return undefined
	}
}
