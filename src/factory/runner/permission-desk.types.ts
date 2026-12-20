import type { JsonRpcAnswer } from './json-rpc.types.ts'
import type { AnswerResult, PendingPermission, PermissionRequest } from './runner.types.ts'

export type HeldPermission = { request: PermissionRequest; resolve(answer: JsonRpcAnswer): void }

export type PermissionDesk = {
	/** A `session/request_permission` of the agent: its answer, now or once held and answered. */
	request(params: { params: unknown }): Promise<JsonRpcAnswer>
	answer(params: { requestId: string; decision: 'allow' | 'reject' }): AnswerResult
	pending(): readonly PendingPermission[]
	/** Answers every held request `cancelled` (R17). */
	cancelAll(): void
	/** Forgets the held requests: the agent that asked is gone. */
	clear(): void
}
