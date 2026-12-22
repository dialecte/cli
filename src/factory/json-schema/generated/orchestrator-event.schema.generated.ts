// Generated from orchestrator-event.schema.json by npm run schema:generate. Do not edit.

/**
 * Dialecte orchestrator log event
 *
 * One line of the orchestrator's log.jsonl: a neutral record of something that happened.
 */
export type OrchestratorEvent = {
	schema: 1
	id: string
	at: string
	kind: string
	subject: string
	facts: {
		[key: string]: unknown
	}
}
