/** A lots file as an agent writes it, checked for its shape. */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, isAbsolute, resolve } from 'node:path'

import { QUOTING_ERRORS } from '../error-reason.constants.ts'
import { errorTextOf } from '../error-reason.ts'
import { FULL_SHA_PATTERN, HEAD_PATTERN } from './handover.constants.ts'

import type { LotPlan, LotsFile, MergeLotPlan } from './handover.types.ts'

/** The lots file, with a relative repository resolved from its folder; or what is wrong with it. */
export function readLotsFile(path: string): LotsFile | string {
	if (!existsSync(path)) return `${path} does not exist`
	let parsed: Partial<LotsFile>
	try {
		parsed = JSON.parse(readFileSync(path, 'utf8')) as Partial<LotsFile>
	} catch (error) {
		return notJsonLineOf({ path, error })
	}
	const { repository, branch, head, lots } = parsed
	if (typeof repository !== 'string' || typeof branch !== 'string' || typeof head !== 'string')
		return `${path} needs "repository", "branch" and "head"`
	if (!HEAD_PATTERN.test(head))
		return `${path}: "head" must be a commit sha or a prefix of one (7 to 40 hexadecimal digits)`
	if ([repository, branch].some((value) => !value || /[\r\n]/.test(value)))
		return `${path}: "repository" and "branch" are one non-empty line each`
	const { target } = parsed as { target?: unknown }
	if (target !== undefined && (typeof target !== 'string' || !target || /[\r\n]/.test(target)))
		return `${path}: "target" is one non-empty line, the branch the lots land on`
	if (!Array.isArray(lots) || lots.length === 0 || !lots.every(isLotPlan))
		return `${path} needs "lots": [{ "paths": [...], "message": "..." } or { "kind": "merge", "branch", "tip", "resolved": { "<path>": "<file>" or null }, "message", "tree"? }]`
	return {
		...parsed,
		repository: isAbsolute(repository) ? repository : resolve(dirname(path), repository),
		branch,
		head,
		lots,
	}
}

/**
 * The lots file that cannot be parsed: the parser's place when it gave one, the reason of a failed read, never the
 * file's text.
 */
function notJsonLineOf(params: { path: string; error: unknown }): string {
	const line = `${params.path} is not JSON`
	const told = errorTextOf(params.error)
	// the bare kind of a JSON fault adds nothing to "is not JSON"
	return told === QUOTING_ERRORS[0].text ? line : `${line} (${told})`
}

/** A merge lot of the lots file: `kind` merge, its branch, tip, resolutions and message (a tree when rehearsed). */
export function isMergeLotPlan(lot: LotPlan | MergeLotPlan): lot is MergeLotPlan {
	return 'kind' in lot && lot.kind === 'merge'
}

function isLotPlan(lot: unknown): lot is LotPlan | MergeLotPlan {
	if (typeof lot !== 'object' || lot === null) return false
	const fields = lot as Record<string, unknown>
	if (typeof fields.message !== 'string') return false
	if (fields.kind === undefined) return Array.isArray(fields.paths)
	return (
		fields.kind === 'merge' &&
		typeof fields.branch === 'string' &&
		typeof fields.tip === 'string' &&
		HEAD_PATTERN.test(fields.tip) &&
		typeof fields.resolved === 'object' &&
		fields.resolved !== null &&
		Object.values(fields.resolved).every((file) => typeof file === 'string' || file === null) &&
		(fields.tree === undefined ||
			(typeof fields.tree === 'string' && FULL_SHA_PATTERN.test(fields.tree)))
	)
}

/** A lot path names a file, or a folder (with or without its trailing `/`) holding it. */
export function lotPathCovers(params: { path: string; file: string }): boolean {
	const folder = params.path.endsWith('/') ? params.path : `${params.path}/`
	return params.file === params.path || params.file.startsWith(folder)
}
