/**
 * One sync of a checkout's skills: it works and returns what it says, the caller prints. `.claude/skills` and
 * `.claude/agents` are written only for the claude target; in a linked worktree the outputs of each target the
 * project does not commit are kept out of git's lists.
 */
import { dirname, join } from 'node:path'

import {
	AGENTS_FILE_FLAGS_REFUSAL,
	CONTRIBUTOR_SYNC_REFUSAL,
	copiedNotLinkedLine,
	ignoredSkillLine,
	notExcludedText,
} from '../../commands/skills.constants.ts'
import { getArg, hasFlag } from '../config.ts'
import { firstLineOf } from '../error-reason.ts'
import { isInWorkTree, probeGit, readGit, tryReadGit } from '../git.ts'
import { listManifestFolders } from '../models/remembered-vendor.ts'
import { isVendorId } from '../models/vendor-id.ts'
import { readProfile } from '../profile/profile.ts'
import {
	AGENTS_ADDED_LINE,
	AGENTS_CREATED_LINE,
	AGENTS_LEFT_ALONE_LINE,
	AGENTS_LEFT_IN_PLACE_LINE,
	AGENTS_UNCHANGED_LINE,
	AGENTS_UNCLOSED_LINE,
	AGENTS_UPDATED_LINE,
} from '../stations/agents-file-check.constants.ts'
import { syncAgentsFileCheck } from '../stations/agents-file-check.ts'
import { planStationAgents } from '../stations/render-station-agent.ts'
import { CLAUDE_AGENTS_FOLDER, LOT_SKILL } from '../stations/station-agents.constants.ts'
import { syncStationAgents } from '../stations/sync-station-agents.ts'
import { excludeLines } from '../worktree/exclude-file.ts'
import { CLAUDE_TARGET } from './skill-targets.constants.ts'
import { isCommitted, isReachedThroughLink } from './skill-targets.ts'
import { AGENT_SKILL_FOLDERS, DEFAULT_AGENTS, MANIFEST_FILE } from './sync-skills.constants.ts'
import {
	discoverSkillSources,
	readSyncManifest,
	rememberVendor,
	selectAudience,
	syncSkills,
} from './sync-skills.ts'

import type { VendorId } from '../models/model-tiers.types.ts'
import type { Profile } from '../profile/profile.types.ts'
import type { AgentsFileCheckState } from '../stations/agents-file-check.types.ts'
import type {
	Excludable,
	SyncCheckoutParams,
	SyncCheckoutResult,
	SyncLine,
} from './sync-checkout.types.ts'
import type { IgnoredSkillSource, SkillSource } from './sync-skills.types.ts'

/** Installs the skills for the agents of `--agent`; throws on an unknown one. */
export function syncCheckout(params: SyncCheckoutParams): SyncCheckoutResult {
	const { argv, cwd } = params
	const agents = askedAgentsOf(argv)
	const profile = refuseNoContributing({ argv, cwd })
	const folders = agents.map((agent) => AGENT_SKILL_FOLDERS[agent])

	if (params.vendor !== undefined)
		rememberEverywhere({ cwd, targets: folders, vendor: params.vendor })

	const targetFolders = folders.map((folder) => join(cwd, folder))
	const contributing = isContributingSync({ argv, targetFolders, profile })
	const discovered = discoverSkillSources({
		cwd,
		from: getArg(argv, 'from'),
		runningPackage: params.runningPackage,
	})
	const { selected: sources, leftOut } = selectAudience({
		sources: discovered.sources,
		contributing,
	})
	const leftOutNames = leftOut.map((source) => source.name)
	const runningSkills = runningSkillsOf({ sources, from: discovered.fromRunningPackage })
	const excludable = excludableOf({ cwd, agents })
	const report = syncSkills({
		sources,
		targetFolders,
		mode: hasFlag(argv, 'copy') || runningSkills.length > 0 ? 'copy' : 'link',
		keepUnshipped: discovered.missingDependencies.length > 0,
		vendor: params.vendor,
		leftOut: leftOutNames,
		contributing,
	})

	const lines = installLinesOf({
		ignored: discovered.ignored,
		runningSkills,
		sources,
		removed: report.removed,
		leftOutNames,
	})
	const extras = syncClaudeCodeExtras({ agents, cwd, vendor: params.vendor, leftOutNames })
	lines.push(...extras.lines)
	const agentsCheck = syncAgentsCheck({
		argv,
		cwd,
		// the check points at the doctor of the cli: enabled while this sync keeps dialecte-lot in any target
		enabled: targetFolders.some((folder) => readSyncManifest(folder).installed.includes(LOT_SKILL)),
	})
	lines.push(...agentsCheck.lines)
	lines.push(
		...closingLinesOf({
			conflicts: report.conflicts,
			missingDependencies: discovered.missingDependencies,
			shipped: sources.length,
		}),
	)
	const notExcluded = excludeOutputs({ cwd, excludable })
	if (notExcluded !== undefined) lines.push(warned(`⚠️  ${notExcludedText(notExcluded)}`))
	return {
		lines,
		leftPaths: [...report.conflicts, ...extras.leftPaths],
		missingDependencies: discovered.missingDependencies,
		notExcluded,
		agentsFile: agentsCheck.agentsFile,
	}
}

/** The agents of `--agent`; throws on an unknown one and on two flags that exclude each other. */
function askedAgentsOf(argv: string[]): readonly string[] {
	const agents = getArg(argv, 'agent')?.split(',') ?? DEFAULT_AGENTS
	const unknownAgents = agents.filter((agent) => !AGENT_SKILL_FOLDERS[agent])
	if (unknownAgents.length)
		throw new Error(
			`skills sync: unknown agent ${unknownAgents.join(', ')} (known: ${Object.keys(AGENT_SKILL_FOLDERS).join(', ')})`,
		)
	if (hasFlag(argv, 'contributing') && hasFlag(argv, 'no-contributing'))
		throw new Error('skills sync: --contributing and --no-contributing exclude each other')
	refuseAgentsFileClash(argv)
	return agents
}

/** The names of the synced skills the running cli supplies, sorted. */
function runningSkillsOf(params: {
	sources: readonly SkillSource[]
	from: readonly string[]
}): string[] {
	return params.sources
		.map((source) => source.name)
		.filter((name) => params.from.includes(name))
		.sort()
}

/** The skills left out for another copy, installed, removed and not installed. */
function installLinesOf(params: {
	ignored: readonly IgnoredSkillSource[]
	runningSkills: string[]
	sources: readonly SkillSource[]
	removed: readonly string[]
	leftOutNames: readonly string[]
}): SyncLine[] {
	const { runningSkills, removed, leftOutNames } = params
	const lines: SyncLine[] = params.ignored.map((entry) => said(ignoredSkillLine(entry)))
	if (runningSkills.length > 0) lines.push(said(copiedNotLinkedLine({ names: runningSkills })))
	for (const source of params.sources) lines.push(said(`✅ ${source.name}  (${source.origin})`))
	for (const name of removed)
		lines.push(
			said(
				leftOutNames.includes(name)
					? `🗑  ${name}  (contributor skill: --contributing installs it)`
					: `🗑  ${name}  (no longer shipped)`,
			),
		)
	const notInstalled = leftOutNames.filter((name) => !removed.includes(name))
	if (notInstalled.length)
		lines.push(
			said(
				`contributor skills not installed: ${notInstalled.join(', ')} (to change a dialecte package: --contributing)`,
			),
		)
	return lines
}

/** What a sync could not do: entries left untouched, dependencies not installed, nothing shipped. */
function closingLinesOf(params: {
	conflicts: readonly string[]
	missingDependencies: readonly string[]
	shipped: number
}): SyncLine[] {
	const { conflicts, missingDependencies } = params
	const lines = conflicts.map((path) =>
		warned(`⚠️  ${path} exists and was not installed by sync: left untouched`),
	)
	if (missingDependencies.length)
		lines.push(
			warned(
				`⚠️  not installed, skipped (nothing removed): ${missingDependencies.join(', ')} - run npm install, then sync again`,
			),
		)
	if (params.shipped === 0 && missingDependencies.length === 0)
		lines.push(said('No dependency ships skills (look for skills/<name>/SKILL.md).'))
	return lines
}

/** `--agents-file` with `--no-agents-file` throws. */
export function refuseAgentsFileClash(argv: string[]): void {
	if (hasFlag(argv, 'agents-file') && hasFlag(argv, 'no-agents-file'))
		throw new Error(AGENTS_FILE_FLAGS_REFUSAL)
}

/** The package's profile; `--no-contributing` in a contributor, which always installs the contributor skills, throws. */
export function refuseNoContributing(params: { argv: string[]; cwd: string }): Profile {
	const profile = readProfile(params.cwd)
	if (profile === 'contributor' && hasFlag(params.argv, 'no-contributing'))
		throw new Error(CONTRIBUTOR_SYNC_REFUSAL)
	return profile
}

/** The line a state of the `AGENTS.md` section says; `missing` and `absent` say none here. */
export function agentsFileStateLines(state: AgentsFileCheckState): SyncLine[] {
	switch (state) {
		case 'created':
			return [said(AGENTS_CREATED_LINE)]
		case 'added':
			return [said(AGENTS_ADDED_LINE)]
		case 'updated':
			return [said(AGENTS_UPDATED_LINE)]
		case 'unchanged':
			return [said(AGENTS_UNCHANGED_LINE)]
		case 'kept':
			return [said(AGENTS_LEFT_IN_PLACE_LINE)]
		case 'unclosed':
			return [warned(AGENTS_UNCLOSED_LINE)]
		case 'missing':
		case 'absent':
			return []
		default:
			return state satisfies never
	}
}

function said(line: string): SyncLine {
	return { stream: 'stdout', line }
}

function warned(line: string): SyncLine {
	return { stream: 'stderr', line }
}

/**
 * Every manifest of the project says the same vendor, the folders of this sync or not. Outside them, the claude one
 * stays as it is, and so does one HEAD holds or a link leads to: no sync changes a tracked manifest it was not asked
 * to sync.
 */
function rememberEverywhere(params: {
	cwd: string
	targets: readonly string[]
	vendor: VendorId
}): void {
	const { cwd, targets } = params
	for (const folder of listManifestFolders(cwd)) {
		const path = `${folder}/${MANIFEST_FILE}`
		const writable =
			targets.includes(folder) ||
			(folder !== AGENT_SKILL_FOLDERS.claude &&
				!isReachedThroughLink({ root: cwd, path }) &&
				!headHolds({ cwd, path }))
		if (writable) rememberVendor({ folder: join(cwd, folder), vendor: params.vendor })
	}
}

/** HEAD holds `path`, or cannot be read; no git repository and no commit yet hold nothing. */
function headHolds(params: { cwd: string; path: string }): boolean {
	const { cwd, path } = params
	if (!isInWorkTree(cwd)) return false
	const head = probeGit({
		root: cwd,
		args: ['rev-parse', '--verify', '--quiet', 'HEAD'],
		noExit: [1],
	})
	if ('no' in head) return false
	const listed = probeGit({ root: cwd, args: ['ls-tree', '--name-only', 'HEAD', '--', path] })
	return !('yes' in listed) || listed.yes !== ''
}

/**
 * A contributor installs the contributor skills, always. In a consumer, `--contributing` installs them too,
 * `--no-contributing` stops; without either, a sync does what the last one did (any target folder's manifest says so).
 */
function isContributingSync(params: {
	argv: string[]
	targetFolders: readonly string[]
	profile: Profile
}): boolean {
	if (params.profile === 'contributor') return true
	if (hasFlag(params.argv, 'contributing')) return true
	if (hasFlag(params.argv, 'no-contributing')) return false
	return params.targetFolders.some((folder) => readSyncManifest(folder).contributing === true)
}

/**
 * What the claude target adds next to the skills: the station agents, owned through the claude skills manifest.
 * Without that target they stay: dropping claude for good is by hand. A settings file is the user's own.
 */
function syncClaudeCodeExtras(params: {
	agents: readonly string[]
	cwd: string
	vendor: VendorId | undefined
	leftOutNames: readonly string[]
}): Pick<SyncCheckoutResult, 'lines' | 'leftPaths'> {
	const { cwd } = params
	if (!params.agents.includes(CLAUDE_TARGET)) return { lines: [], leftPaths: [] }
	const manifest = readSyncManifest(join(cwd, AGENT_SKILL_FOLDERS.claude))
	const vendor = params.vendor ?? manifest.vendor
	// the agents point at the skills: without dialecte-lot installed for Claude Code there is nothing to point at
	const hasLot = manifest.installed.includes(LOT_SKILL)
	const plan = hasLot
		? planStationAgents({ vendor: vendor !== undefined && isVendorId(vendor) ? vendor : undefined })
		: { kind: 'files' as const, files: [] }
	const agents = syncStationAgents({ cwd, plan })
	const lines: SyncLine[] = [
		...agents.written.map((name) => said(`✅ ${CLAUDE_AGENTS_FOLDER}/${name}`)),
		...agents.removed.map((name) =>
			said(`🗑  ${CLAUDE_AGENTS_FOLDER}/${name}  (no longer produced)`),
		),
		...agents.conflicts.map((path) =>
			warned(`⚠️  ${path} exists and was not written by sync: left untouched`),
		),
	]
	if (!hasLot)
		lines.push(
			said(
				// shipped, and this consumer sync left it out
				params.leftOutNames.includes(LOT_SKILL)
					? 'no station agents: they come with the contributor skills (--contributing)'
					: `no station agents: no dependency ships the ${LOT_SKILL} skill`,
			),
		)
	if (hasLot && agents.skippedReason) lines.push(said(agents.skippedReason))
	return { lines, leftPaths: agents.conflicts }
}

/** The session-start check in the project's `AGENTS.md`, for every agent: independent of the claude target. */
function syncAgentsCheck(params: {
	argv: string[]
	cwd: string
	enabled: boolean
}): Pick<SyncCheckoutResult, 'lines' | 'agentsFile'> {
	if (hasFlag(params.argv, 'no-agents-file'))
		return { lines: [said(AGENTS_LEFT_ALONE_LINE)], agentsFile: 'left-alone' }
	const state = syncAgentsFileCheck({
		cwd: params.cwd,
		enabled: params.enabled,
		create: hasFlag(params.argv, 'agents-file'),
	})
	return { lines: agentsFileStateLines(state), agentsFile: state }
}

/** The targets of a linked worktree the project does not commit; asked before the sync writes, whose outputs are not the project's. */
function excludableOf(params: { cwd: string; agents: readonly string[] }): Excludable {
	const { cwd } = params
	try {
		const place = tryReadGit({
			root: cwd,
			args: [
				'rev-parse',
				'--path-format=absolute',
				'--git-dir',
				'--git-common-dir',
				'--show-prefix',
			],
		})
		if (place === undefined) return { prefix: '', agents: [] }
		const [gitFolder, commonFolder, prefix] = place.split('\n')
		if (gitFolder === commonFolder) return { prefix, agents: [] }
		const agents = params.agents.filter(
			(agent) => !isCommitted({ worktree: cwd, agent, folder: AGENT_SKILL_FOLDERS[agent] }),
		)
		return { prefix, agents }
	} catch (error) {
		return { failure: firstLineOf(error) }
	}
}

/**
 * Each path those targets' manifests own that git lists as untracked goes to the shared exclude file. A path reached
 * through a link is another folder's: left as git sees it. A failure is returned, the sync's work kept.
 */
function excludeOutputs(params: { cwd: string; excludable: Excludable }): string | undefined {
	const { cwd, excludable } = params
	if ('failure' in excludable) return excludable.failure
	try {
		const lines = excludable.agents
			.flatMap((agent) => ownedPathsOf({ cwd, agent }))
			.filter((path) => !isReachedThroughLink({ root: cwd, path: dirname(path) }))
			.filter(
				(path) =>
					readGit({
						root: cwd,
						args: ['ls-files', '--others', '--exclude-standard', '--', path],
					}) !== '',
			)
			.map((path) => `/${excludable.prefix}${path}`)
		if (lines.length) excludeLines({ worktree: cwd, lines })
		return undefined
	} catch (error) {
		return firstLineOf(error)
	}
}

/** What the manifest of a target owns, its own file included, relative to the checkout. */
function ownedPathsOf(params: { cwd: string; agent: string }): string[] {
	const folder = AGENT_SKILL_FOLDERS[params.agent]
	const manifest = readSyncManifest(join(params.cwd, folder))
	const stationAgents = params.agent === CLAUDE_TARGET ? (manifest.stationAgents ?? []) : []
	return [
		`${folder}/${MANIFEST_FILE}`,
		...manifest.installed.map((name) => `${folder}/${name}`),
		...stationAgents.map((name) => `${CLAUDE_AGENTS_FOLDER}/${name}`),
	]
}
