/**
 * What is wrong with the skills and station agents of a checkout, one list for the doctor and `lot station start`:
 * a start refuses only what its printed sync clears.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import { staleItemsOf } from '../doctor/skill-origin.ts'
import { firstLineOf } from '../error-reason.ts'
import { isLink, isPresent } from '../file-system.ts'
import { mainCheckoutOf } from '../git.ts'
import { VENDOR_IDS } from '../models/model-tiers.constants.ts'
import { listManifestFolders } from '../models/remembered-vendor.ts'
import { readProfile } from '../profile/profile.ts'
import { stationAgentDetailOf, stationAgentFaultsOf } from '../stations/station-agent-faults.ts'
import { CLAUDE_AGENTS_FOLDER, LOT_SKILL } from '../stations/station-agents.constants.ts'
import { CLAUDE_TARGET } from './skill-targets.constants.ts'
import { skillTargetsOf, syncChoicesOf } from './skill-targets.ts'
import { COPY_MARKER_FILE, MANIFEST_FILE } from './sync-skills.constants.ts'
import {
	discoverSkillSources,
	isOwnedEntry,
	readSyncManifest,
	selectAudience,
} from './sync-skills.ts'

import type { SkillFault, SkillsStartCheck } from './skill-faults.types.ts'
import type { SkillTarget, SyncChoices, SyncGroup } from './skill-targets.types.ts'
import type { SkillSource, SyncManifest } from './sync-skills.types.ts'

/** The faults of the skills a sync of `folder` installs, against its manifest and the disk. */
export function skillFaultsOf(params: {
	folder: string
	sources: readonly SkillSource[]
	manifest: SyncManifest
}): SkillFault[] {
	const { folder, manifest } = params
	return params.sources.flatMap(function faultsOfSource(source): SkillFault[] {
		const listedInManifest = manifest.installed.includes(source.name)
		const syncClears = wouldSyncWrite({ folder, source, listedInManifest })
		if (!listedInManifest || isGone(join(folder, source.name)))
			return [{ kind: 'lacks', text: source.name, syncClears }]
		return staleItemsOf({ skillsFolder: folder, source, manifest }).map((text) => ({
			kind: 'stale',
			text,
			syncClears,
		}))
	})
}

/** The line of a folder's skill faults, the lacking ones first; undefined when there is none. */
export function skillDetailOf(params: {
	folder: string
	faults: readonly SkillFault[]
}): string | undefined {
	const { folder, faults } = params
	const lacking = faults.filter((fault) => fault.kind === 'lacks').map((fault) => fault.text)
	if (lacking.length) return `${folder} lacks ${lacking.join(', ')}`
	if (faults.length) return `${folder} holds ${faults.map((fault) => fault.text).join('; ')}`
	return undefined
}

/**
 * The managed targets of a lot's worktree judged; `null`: the lot has none. A manifest of the worktree that does not
 * read throws; anything else that stops the reading is `unjudged`.
 */
export function skillsStartCheckOf(params: {
	worktree: string | null
	env: Readonly<Record<string, string | undefined>>
	runningPackage: string
}): SkillsStartCheck {
	const { worktree, env, runningPackage } = params
	if (worktree === null || !existsSync(worktree)) return { kind: 'fine' }
	// read first, outside the catch: the worktree's own broken manifest keeps the start's refusal
	for (const folder of listManifestFolders(worktree)) readSyncManifest(join(worktree, folder))
	try {
		return judgedCheckOf({ worktree, env, runningPackage })
	} catch (error) {
		return { kind: 'unjudged', worktree, reason: firstLineOf(error) }
	}
}

function judgedCheckOf(params: {
	worktree: string
	env: Readonly<Record<string, string | undefined>>
	runningPackage: string
}): SkillsStartCheck {
	const { worktree, env, runningPackage } = params
	const main = mainCheckoutOf(worktree)
	const targets = skillTargetsOf({ worktree, main, env }).filter(
		(target) => target.kind === 'managed',
	)
	if (targets.length === 0) return { kind: 'fine' }
	const { sources } = discoverSkillSources({ cwd: worktree, runningPackage })
	const choices = syncChoicesOf({ worktree, main, env, targets })
	const contributor = readProfile(worktree) === 'contributor'
	const faults = targets.flatMap((target) =>
		targetFaultsOf({ worktree, target, sources, choices, contributor }),
	)
	if (faults.length === 0) return { kind: 'fine' }
	return {
		kind: 'out-of-sync',
		worktree,
		faults: faults.join('; '),
		syncs: choices.groups.map((group) => ({
			targets: group.targets.map((target) => target.agent).join(','),
			options: syncOptionsOf({ group, contributing: choices.contributing }),
		})),
	}
}

/** The faults of one managed target that a sync clears: its skills, then its station agents. */
function targetFaultsOf(params: {
	worktree: string
	target: SkillTarget
	sources: readonly SkillSource[]
	choices: SyncChoices
	contributor: boolean
}): string[] {
	const { worktree, target, sources, choices, contributor } = params
	const folder = join(worktree, target.folder)
	const synced = existsSync(join(folder, MANIFEST_FILE))
	const manifest = readSyncManifest(folder)
	const expected = selectAudience({
		sources,
		contributing: contributor || (synced ? manifest.contributing === true : choices.contributing),
	}).selected
	const writable = expected.filter((source) =>
		wouldSyncWrite({
			folder,
			source,
			listedInManifest: manifest.installed.includes(source.name),
		}),
	)
	if (!synced) return writable.length ? [`${target.folder} holds no skills`] : []
	const skills = skillDetailOf({
		folder: target.folder,
		faults: skillFaultsOf({ folder, sources: expected, manifest }).filter(
			(fault) => fault.syncClears,
		),
	})
	const holdsLot =
		manifest.installed.includes(LOT_SKILL) || writable.some((source) => source.name === LOT_SKILL)
	const agents =
		target.agent === CLAUDE_TARGET && holdsLot
			? stationAgentsFaultOf({ worktree, vendor: choices.groups[0].vendor })
			: undefined
	return [skills, agents].filter((fault) => fault !== undefined)
}

function stationAgentsFaultOf(params: {
	worktree: string
	vendor: SyncGroup['vendor']
}): string | undefined {
	if (params.vendor === undefined)
		return `${CLAUDE_AGENTS_FOLDER} holds no station agents and no model vendor is remembered: name the project's in the command`
	return stationAgentDetailOf(stationAgentFaultsOf({ cwd: params.worktree, vendor: params.vendor }))
}

/** `--contributing` and `--vendor`: a vendor is named when known, and asked for when claude needs one. */
function syncOptionsOf(params: { group: SyncGroup; contributing: boolean }): string {
	const { group, contributing } = params
	const { vendor } = group
	const asked = group.targets.some((target) => target.agent === CLAUDE_TARGET)
		? `<${VENDOR_IDS.join('|')}>`
		: undefined
	const named = vendor ?? asked
	return `${contributing ? ' --contributing' : ''}${named === undefined ? '' : ` --vendor ${named}`}`
}

/** A sync writes this entry: nothing is there, or what is there is its own. */
function wouldSyncWrite(params: {
	folder: string
	source: SkillSource
	listedInManifest: boolean
}): boolean {
	const path = join(params.folder, params.source.name)
	return (
		!isPresent(path) ||
		isOwnedEntry({
			path,
			name: params.source.name,
			listedInManifest: params.listedInManifest,
			sourcePath: params.source.path,
		})
	)
}

/** Nothing there, or a synced copy without its `SKILL.md`; a link is judged by where it leads. */
function isGone(path: string): boolean {
	if (!isPresent(path)) return true
	return (
		!isLink(path) && existsSync(join(path, COPY_MARKER_FILE)) && !existsSync(join(path, 'SKILL.md'))
	)
}
