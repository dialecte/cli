import { isRecord } from '../../is-record.ts'
import { HELD_COMMAND_PART, HELD_LINE, HELD_UNKNOWN_KIND } from './held-line.constants.ts'
import { filledOf } from './template-fill.ts'

import type { PermissionRequest } from '../runner.types.ts'

/** The command a request carries in its `rawInput`: a string as it is, any other value as its JSON, else none. */
function commandOf(params: { request: PermissionRequest }): string | undefined {
	const { rawInput } = params.request.toolCall
	if (!isRecord(rawInput) || rawInput.command === undefined) return undefined
	const { command } = rawInput
	return typeof command === 'string' ? command : JSON.stringify(command)
}

/**
 * The one line that says a request is held for a person: its kind, title and command in full, every control
 * character of them shown escaped, and the command that answers it.
 */
export function heldLineOf(params: {
	requestId: string
	request: PermissionRequest
	session: string
	escape(text: string): string
}): string {
	const { requestId, request, session, escape } = params
	const { kind, title } = request.toolCall
	const command = commandOf({ request })
	const what = `${typeof title === 'string' ? escape(title) : ''}${
		command === undefined
			? ''
			: filledOf({ template: HELD_COMMAND_PART, values: { command: escape(command) } })
	}`
	return filledOf({
		template: HELD_LINE,
		values: {
			request: escape(requestId),
			kind: typeof kind === 'string' ? escape(kind) : HELD_UNKNOWN_KIND,
			what,
			session: escape(session),
		},
	})
}
