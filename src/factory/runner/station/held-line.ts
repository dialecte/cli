import { isRecord } from '../../is-record.ts'
import {
	COMMAND_ASK_LINES,
	HELD_COMMAND_PART,
	HELD_LINE,
	HELD_REASON_PART,
	HELD_UNKNOWN_KIND,
} from './held-line.constants.ts'
import { filledOf } from './template-fill.ts'

import type { PermissionRequest } from '../runner.types.ts'

/** The command a request carries in its `rawInput`: a string as it is, any other value as its JSON, else none. */
function commandOf(params: { request: PermissionRequest }): string | undefined {
	const { rawInput } = params.request.toolCall
	if (!isRecord(rawInput) || rawInput.command === undefined) return undefined
	const { command } = rawInput
	return typeof command === 'string' ? command : JSON.stringify(command)
}

/** The words of a reason; nothing for no reason or one with no words. */
function reasonPartOf(params: { because: string | undefined }): string {
	const { because } = params
	if (because === undefined || !Object.hasOwn(COMMAND_ASK_LINES, because)) return ''
	const reason = COMMAND_ASK_LINES[because as keyof typeof COMMAND_ASK_LINES]
	return filledOf({ template: HELD_REASON_PART, values: { reason } })
}

/**
 * The one line that says a request is held for a person: its kind, title and command in full, every control
 * character of them shown escaped, why the rule held it, and the command that answers it.
 */
export function heldLineOf(params: {
	requestId: string
	request: PermissionRequest
	session: string
	escape(text: string): string
	because?: string
}): string {
	const { requestId, request, session, escape, because } = params
	const { kind, title } = request.toolCall
	const command = commandOf({ request })
	const what = `${typeof title === 'string' ? escape(title) : ''}${
		command === undefined
			? ''
			: filledOf({ template: HELD_COMMAND_PART, values: { command: escape(command) } })
	}${reasonPartOf({ because })}`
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
