import { readlinkSync, realpathSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'

import { isLink } from '../file-system.ts'
import {
	danglingLinkItem,
	MODULES_FOLDER,
	movedCopyItem,
	movedLinkItem,
	versionCopyItem,
} from './skill-origin.constants.ts'

import type { StaleSkillParams } from './skill-origin.types.ts'

/**
 * What is stale about one synced skill, as items of the folder line (none: current). A link is stale when it
 * dangles or points into a package other than the origin that ships the skill now; a copy, when it was taken from
 * another package or another version, except a copy recorded as 'workspace', which gets no staleness judgement.
 */
export function staleItemsOf(params: StaleSkillParams): string[] {
	const path = join(params.skillsFolder, params.source.name)
	return isLink(path) ? staleLinkItems({ ...params, path }) : staleCopyItems(params)
}

function staleLinkItems(params: StaleSkillParams & { path: string }): string[] {
	const { path, source } = params
	if (!resolves(path)) return [danglingLinkItem({ name: source.name })]
	const linkedInto = packageOfTarget(resolve(dirname(path), readlinkSync(path)))
	if (linkedInto === undefined || linkedInto === source.origin) return []
	return [movedLinkItem({ name: source.name, linkedInto, origin: source.origin })]
}

function staleCopyItems(params: StaleSkillParams): string[] {
	const { source, manifest } = params
	const recorded = manifest.versions[source.name]
	if (recorded?.kind === 'workspace') return []
	if (recorded?.package !== undefined && recorded.package !== source.origin)
		return [
			movedCopyItem({ name: source.name, copiedFrom: recorded.package, origin: source.origin }),
		]
	if (source.version === undefined || recorded?.version === source.version) return []
	return [
		versionCopyItem({
			name: source.name,
			origin: source.origin,
			recorded: recorded?.version,
			installed: source.version,
		}),
	]
}

function resolves(path: string): boolean {
	try {
		realpathSync(path)
		return true
	} catch {
		return false
	}
}

/** The package after the last `node_modules/` of a path (`@scope/name` when scoped); none outside node_modules. */
function packageOfTarget(target: string): string | undefined {
	const segments = target.split(sep)
	const index = segments.lastIndexOf(MODULES_FOLDER)
	if (index === -1) return undefined
	const [first, second] = segments.slice(index + 1)
	if (first === undefined) return undefined
	return first.startsWith('@') ? (second === undefined ? undefined : `${first}/${second}`) : first
}
