/**
 * The skills of a new worktree synced for its managed targets, and what to say of it, one note a fact: no prompt, no
 * network, no `AGENTS.md`, and a failure is a note, never a failed start. A review throwaway is never synced.
 */
import { existsSync } from 'node:fs'
import { join, relative } from 'node:path'

import { notExcludedText, skippedDependenciesNote } from '../../commands/skills.constants.ts'
import { firstLineOf } from '../error-reason.ts'
import { VENDOR_IDS } from '../models/model-tiers.constants.ts'
import { ownCliCommand } from '../own-cli-command.ts'
import { shellWord } from '../shell-quote.ts'
import { LOT_SKILL } from '../stations/station-agents.constants.ts'
import { CLAUDE_TARGET } from './skill-targets.constants.ts'
import { skillTargetsOf, syncChoicesOf } from './skill-targets.ts'
import { syncCheckout } from './sync-checkout.ts'
import { readSyncManifest } from './sync-skills.ts'

import type { SkillTarget } from './skill-targets.types.ts'
import type { BootstrapSkillsParams } from './sync-checkout.types.ts'

/** The notes of the sync of `worktree`; none when it has no target. */
export function bootstrapSkills(params: BootstrapSkillsParams): string[] {
	try {
		return syncedNotesOf(params)
	} catch (error) {
		return [`skills not synced: ${firstLineOf(error)}`]
	}
}

function syncedNotesOf(params: BootstrapSkillsParams): string[] {
	const { worktree, main, env, runningPackage } = params
	const targets = skillTargetsOf({ worktree, main, env })
	const managed = targets.filter((target) => target.kind === 'managed')
	const left = targets.filter((target) => target.kind !== 'managed')
	const leftNotes = left.map((target) => leftNoteOf({ worktree, target }))
	if (managed.length === 0) return leftNotes

	const { groups, contributing } = syncChoicesOf({ worktree, main, env, targets: managed })
	const flags = ['--no-agents-file', ...(contributing ? ['--contributing'] : [])]
	const synced = groups.map((group) =>
		syncCheckout({
			argv: ['--agent', agentsOf(group.targets), ...flags],
			cwd: worktree,
			vendor: group.vendor,
			runningPackage,
		}),
	)
	const leftPaths = synced.flatMap((result) => result.leftPaths)
	const missingDependencies = [...new Set(synced.flatMap((result) => result.missingDependencies))]
	const notExcluded = new Set(synced.flatMap((result) => result.notExcluded ?? []))
	const paths = leftPaths.map((path) => relative(worktree, path)).sort()
	return [
		`skills synced: ${managed.map((target) => target.folder).join(', ')}`,
		...(missingDependencies.length ? [skippedDependenciesNote(missingDependencies)] : []),
		...leftNotes,
		...(paths.length
			? [`skills left as they are: ${paths.join(', ')} (not installed by a sync)`]
			: []),
		...(groups[0].vendor === undefined && holdsLotForClaude({ worktree, managed })
			? [vendorNoteOf({ main, agents: agentsOf(managed) })]
			: []),
		...[...notExcluded].map((reason) => notExcludedText(reason)),
	]
}

/** The `--agent` value of a sync of `targets`. */
function agentsOf(targets: readonly SkillTarget[]): string {
	return targets.map((target) => target.agent).join(',')
}

/** Why a target was not synced; for a committed one, the skills its manifest lists and the worktree does not hold. */
function leftNoteOf(params: { worktree: string; target: SkillTarget }): string {
	const { worktree, target } = params
	const why = target.kind === 'link' ? 'a link' : 'committed'
	const note = `skills not synced: ${target.folder} is ${why}: the project keeps it`
	if (target.kind !== 'committed') return note
	const folder = join(worktree, target.folder)
	const lacking = readSyncManifest(folder).installed.filter(
		(name) => !existsSync(join(folder, name, 'SKILL.md')),
	)
	return lacking.length ? `${note} and lacks ${lacking.join(', ')} here` : note
}

/** True when claude was synced with `dialecte-lot`, whose station agents need a vendor. */
function holdsLotForClaude(params: { worktree: string; managed: readonly SkillTarget[] }): boolean {
	return params.managed.some(
		(target) =>
			target.agent === CLAUDE_TARGET &&
			readSyncManifest(join(params.worktree, target.folder)).installed.includes(LOT_SKILL),
	)
}

/** The sync of the main checkout that remembers a vendor, once. */
function vendorNoteOf(params: { main: string; agents: string }): string {
	const [, entry] = ownCliCommand()
	return `no model vendor is remembered, so no station agents: run cd ${shellWord(params.main)} && node ${shellWord(entry)} skills sync --agent ${params.agents} --no-agents-file --vendor <${VENDOR_IDS.join('|')}> once`
}
