// Generated from judgement-run-1.schema.json by npm run schema:generate. Do not edit.

/** What one judgement run used and how it ended */
export type JudgementRun1 = {
	kind: 'judgement-run'
	kindVersion: 1
	visibility: 'local'
	subject: {
		kind?: 'runs'
		id?: string
		[key: string]: unknown
	}
	body: {
		judgement: string
		kindHash: string
		side: 'orchestration' | 'lot'
		inputs: readonly { what: string; hash: string; changed?: boolean }[]
		askedTier: 'fast' | 'standard' | 'strong' | 'frontier'
		setModel?: JudgementRun1Model
		end?: {
			state: 'answered' | 'invalid-answer' | 'failed'
			outcome?:
				| 'ended'
				| 'cancelled'
				| 'budget'
				| 'rate-limited'
				| 'sign-in-needed'
				| 'agent-error'
				| 'mode-escaped'
				| 'exited'
				| 'protocol-error'
				| 'stalled'
				| 'stopped'
				| 'no-verdict'
				| 'outside-verdict'
				| 'unasked-call'
				| 'relay-failed'
				| 'print-failed'
			servedModels: readonly JudgementRun1Model[]
			tokens: {
				input?: number
				output?: number
				cacheRead?: number
				cacheWrite?: number
				total?: number
			}
			exactness: 'exact' | 'atLeast'
		}
	}
	[key: string]: unknown
}

export type JudgementRun1Model = string
