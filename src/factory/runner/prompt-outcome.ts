import { isRecord } from '../../lib/knowledge/ask/read-report-fields.ts'
import {
	CANCELLED_STOP_REASON,
	ENDED_STOP_REASONS,
	JSON_RPC_AUTH_REQUIRED,
	JSON_RPC_RATE_LIMITED,
} from './runner.constants.ts'

import type { JsonRpcAnswer, JsonRpcError } from './json-rpc.types.ts'
import type { PromptOutcome } from './runner.types.ts'

/** The outcome of a `session/prompt` answer: a result or a JSON-RPC error, as data (R11, R12, R15). */
export function promptOutcomeOf(params: { answer: JsonRpcAnswer }): PromptOutcome {
	const { answer } = params
	if ('error' in answer) return errorOutcomeOf({ error: answer.error })
	const stopReason = isRecord(answer.result) ? answer.result.stopReason : undefined
	const ended = ENDED_STOP_REASONS.find(function isIt(reason) {
		return reason === stopReason
	})
	if (ended !== undefined) return { kind: 'ended', stopReason: ended }
	if (stopReason === CANCELLED_STOP_REASON) return { kind: 'cancelled' }
	return {
		kind: 'protocol-error',
		detail: `the prompt result has stop reason ${String(stopReason)}`,
	}
}

function errorOutcomeOf(params: { error: JsonRpcError }): PromptOutcome {
	const { code, message, data } = params.error
	const fields = isRecord(data) ? data : {}
	if (code === JSON_RPC_AUTH_REQUIRED) return { kind: 'sign-in-needed' }
	if (code === JSON_RPC_RATE_LIMITED)
		return {
			kind: 'rate-limited',
			...(typeof fields.resetsAt === 'string' && { resetsAt: fields.resetsAt }),
			...(typeof fields.poolId === 'string' && { pool: fields.poolId }),
		}
	return {
		kind: 'agent-error',
		code,
		message,
		...(typeof fields.errorKind === 'string' && { errorKind: fields.errorKind }),
	}
}
