/** The agent folders of a worktree that skills belong in, what a sync may do with each, and what it is asked with. */
import { existsSync } from 'node:fs'
import { basename, join } from 'node:path'

import { isLink, isPresent } from '../file-system.ts'
import { readGit } from '../git.ts'
import { detectAgentHosts } from '../models/detect-agent-hosts.ts'
import { VENDOR_HOSTS } from '../models/model-tiers.constants.ts'
import { listManifestFolders, readRememberedVendor } from '../models/remembered-vendor.ts'
import { isVendorId } from '../models/vendor-id.ts'
import { CLAUDE_AGENTS_FOLDER } from '../stations/station-agents.constants.ts'
import { CLAUDE_TARGET } from './skill-targets.constants.ts'
import { AGENT_SKILL_FOLDERS, MANIFEST_FILE } from './sync-skills.constants.ts'
import { isOwnedEntry, readSyncManifest } from './sync-skills.ts'

import type { VendorId } from '../models/model-tiers.types.ts'
import type {
	SkillTarget,
	SkillTargetKind,
	SkillTargetsParams,
	SyncChoices,
	SyncChoicesParams,
} from './skill-targets.types.ts'

/**
 * The targets of the detected hosts, of the manifests here and of those in the main checkout, in the folders' order;
 * none without a root `package.json`. Throws when there is a target and HEAD cannot be read.
 */
export function skillTargetsOf(params: SkillTargetsParams): SkillTarget[] {
	const { worktree, main, env } = params
	if (!existsSync(join(worktree, 'package.json'))) return []
	const hosts = detectAgentHosts({ env })
	const ofHosts = VENDOR_HOSTS.filter((host) => hosts.includes(host.agent)).map(
		(host) => host.skillTarget,
	)
	const manifests = [...listManifestFolders(worktree), ...listManifestFolders(main)]
	return Object.entries(AGENT_SKILL_FOLDERS)
		.filter(([agent, folder]) => ofHosts.includes(agent) || manifests.includes(folder))
		.map(([agent, folder]) => ({ agent, folder, kind: kindOf({ worktree, agent, folder }) }))
}

/** True when `path` (relative to `root`) is a link or is reached through one inside `root`. */
export function isReachedThroughLink(params: { root: string; path: string }): boolean {
	const names = params.path.split('/')
	return names.some((_name, index) => isLink(join(params.root, ...names.slice(0, index + 1))))
}

/**
 * The targets grouped by the vendor each remembers, so that no sync changes it, and the main checkout's contributor
 * choice. A target remembering none joins the first group; where none does, one group, its vendor the one known here,
 * in the main checkout or from a detected host.
 */
export function syncChoicesOf(params: SyncChoicesParams): SyncChoices {
	const { worktree, main, env, targets } = params
	const remembered = targets.map((target) => ({
		target,
		vendor: vendorOfTarget({ worktree, main, folder: target.folder }),
	}))
	const first =
		remembered.find((entry) => entry.vendor !== undefined)?.vendor ??
		readRememberedVendor(worktree).vendor ??
		readRememberedVendor(main).vendor ??
		singleHostVendorOf({ env })
	const groups = new Map<VendorId | undefined, SkillTarget[]>()
	for (const { target, vendor = first } of remembered)
		groups.set(vendor, [...(groups.get(vendor) ?? []), target])
	return {
		groups: [...groups].map(([vendor, grouped]) => ({ vendor, targets: grouped })),
		contributing: listManifestFolders(main).some(
			(folder) => readSyncManifest(join(main, folder)).contributing === true,
		),
	}
}

/** The known vendor the manifest of `folder` remembers in the worktree, else in the main checkout. */
function vendorOfTarget(params: {
	worktree: string
	main: string
	folder: string
}): VendorId | undefined {
	return [params.worktree, params.main]
		.map((root) => readSyncManifest(join(root, params.folder)).vendor)
		.find((vendor) => vendor !== undefined && isVendorId(vendor)) as VendorId | undefined
}

/** The one vendor the detected single-vendor hosts serve; undefined for none or several. */
function singleHostVendorOf(params: { env: SkillTargetsParams['env'] }): VendorId | undefined {
	const hosts = detectAgentHosts(params)
	const vendors = new Set(
		VENDOR_HOSTS.filter((host) => hosts.includes(host.agent) && host.vendors.length === 1).map(
			(host) => host.vendors[0],
		),
	)
	const [vendor, another] = vendors
	return another === undefined ? vendor : undefined
}

function kindOf(params: { worktree: string; agent: string; folder: string }): SkillTargetKind {
	const { worktree, agent, folder } = params
	const paths = [folder, ...agentsFoldersOf(agent)]
	if (paths.some((path) => isReachedThroughLink({ root: worktree, path }))) return 'link'
	return isCommitted({ worktree, agent, folder }) ? 'committed' : 'managed'
}

/** The station agents' folder belongs to the claude target alone. */
function agentsFoldersOf(agent: string): readonly string[] {
	return agent === CLAUDE_TARGET ? [CLAUDE_AGENTS_FOLDER] : []
}

/** HEAD holds the manifest, or an entry or a station agent file a sync would replace or remove. */
export function isCommitted(params: { worktree: string; agent: string; folder: string }): boolean {
	const { worktree, folder } = params
	const agentsFolders = agentsFoldersOf(params.agent)
	const held = readGit({
		root: worktree,
		args: [
			'ls-tree',
			'--name-only',
			'HEAD',
			'--',
			...[folder, ...agentsFolders].map((path) => `${path}/`),
		],
	})
		.split('\n')
		.filter(Boolean)
	if (held.length === 0) return false
	const manifest = readSyncManifest(join(worktree, folder))
	return held.some(function syncWouldTouch(path): boolean {
		const name = basename(path)
		if (path === `${folder}/${MANIFEST_FILE}`) return true
		if (!path.startsWith(`${folder}/`)) return manifest.stationAgents?.includes(name) === true
		const listedInManifest = manifest.installed.includes(name)
		const entry = join(worktree, path)
		if (!isPresent(entry)) return listedInManifest
		return isOwnedEntry({ path: entry, name, listedInManifest, sourcePath: undefined })
	})
}
