import { isAbsolute } from 'node:path'

import { isRecord } from '../is-record.ts'
import { permissionRuleOf } from '../runner/station/permission-rule.ts'
import {
	ALLOWED_KINDS,
	COMMAND_KEY,
	LEADING_OUTSIDE_PATTERN,
	LOOK_KINDS,
	STEP_SEPARATOR_PATTERN,
} from './judgement.constants.ts'

import type { PermissionRequest, PermissionRule } from '../runner/runner.types.ts'

/** The permission rule of one judgement, which never holds a request for a person, and its count of refused looks. */
export function judgementRuleOf(params: { repository: string }): {
	rule: PermissionRule
	refusedLooks(): number
} {
	const { repository } = params
	// every command is rejected before this rule is asked, so its station is never read; `read` rejects every edit
	const stationRule = permissionRuleOf({
		access: 'read',
		station: 'reviewer',
		protectedFolders: [],
		worktree: repository,
		lotFolder: repository,
	})
	let refused = 0

	function isAllowed(request: PermissionRequest): boolean {
		const { kind, rawInput, locations } = request.toolCall
		if (typeof kind !== 'string' || !ALLOWED_KINDS.includes(kind)) return false
		if (holdsCommand(rawInput)) return false

		const namesNoPath =
			locations === undefined ||
			locations === null ||
			(Array.isArray(locations) && locations.length === 0)
		if (LOOK_KINDS.includes(kind) && namesNoPath) {
			return (
				isRecord(rawInput) && textsOf(rawInput).every((text) => !leadsOutside({ text, request }))
			)
		}
		return stationRule({ request }).decision === 'allow'
	}

	/** Whether a text of a raw input, read as a path or a pattern of paths, may reach outside the repository. */
	function leadsOutside(given: { text: string; request: PermissionRequest }): boolean {
		const { text, request } = given
		if (LEADING_OUTSIDE_PATTERN.test(text)) return true
		if (text.split(STEP_SEPARATOR_PATTERN).includes('..')) return true
		if (!isAbsolute(text)) return false

		const toolCall = { kind: 'read', locations: [{ path: text }] }
		return stationRule({ request: { ...request, toolCall } }).decision !== 'allow'
	}

	return {
		rule({ request }) {
			if (isAllowed(request)) return { decision: 'allow' }
			const { kind } = request.toolCall
			if (typeof kind === 'string' && LOOK_KINDS.includes(kind)) refused += 1
			return { decision: 'reject' }
		},
		refusedLooks: () => refused,
	}
}

/** Whether a raw input has a `command` key at any depth. */
function holdsCommand(value: unknown): boolean {
	if (Array.isArray(value)) return value.some(holdsCommand)
	if (!isRecord(value)) return false
	return Object.hasOwn(value, COMMAND_KEY) || Object.values(value).some(holdsCommand)
}

/** Every text in a value, at any depth in its objects and lists. */
function textsOf(value: unknown): readonly string[] {
	if (typeof value === 'string') return [value]
	if (Array.isArray(value)) return value.flatMap(textsOf)
	return isRecord(value) ? Object.values(value).flatMap(textsOf) : []
}
