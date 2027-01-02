// Generated from runner.schema.json by npm run schema:generate. Do not edit.

import type { LotExitError } from './lot-exit.schema.generated.ts'

/** The output of runner --json */
export type Runner =
	| RunnerRun
	| RunnerList
	| RunnerFrame
	| RunnerAck
	| RunnerRefusal
	| RunnerJudgement
	| LotExitError

/** `runner send`, `cancel`, `answer` and `stop`: the relay's acknowledgement. */
export type RunnerAck = {
	schema: 1
	kind: 'ack'
	session: string
	id: string
	result: 'queued' | 'cancel-sent' | 'answered' | 'not-pending' | 'stopping' | 'refused'
	line?: string
}

/** What a session on the agent observed: the tokens, the served models, the context peak, the outcomes. */
export type RunnerAcpObservation = {
	via: 'acp'
	askedTier: 'fast' | 'standard' | 'strong' | 'frontier'
	agentPin: string
	protocolVersion: number
	sessionId: string
	how: 'new' | 'resume' | 'load'
	setModel?: string
	setEffort?: string
	mode?: string
	servedModels: readonly string[]
	tokens: {
		input?: number
		output?: number
		cacheRead?: number
		cacheWrite?: number
		total?: number
	}
	peakContext?: {
		used: number
		size: number
	}
	cost?: RunnerCost
	prompts: number
	outcomes: readonly RunnerPromptOutcome[]
	exit?: RunnerExitFact
	durationMs: number
	partial: boolean
}

/** Money the agent reported: an amount and its currency. */
export type RunnerCost = {
	amount: number
	currency: string
}

/** One runner event of a session, in the form it has in the relay history. */
export type RunnerEvent =
	| {
			kind: 'update'
			update: {
				sessionUpdate: string
				[key: string]: unknown
			}
	  }
	| {
			kind: 'notice'
			method: string
			params?:
				| {
						[key: string]: unknown
				  }
				| readonly unknown[]
				| string
				| number
				| boolean
				| null
	  }
	| {
			kind: 'permission-asked'
			requestId: string
			request: RunnerPermissionRequest
			because?: string
	  }
	| {
			kind: 'permission-answered'
			requestId: string
			decision: 'allow' | 'reject' | 'cancelled'
			by: 'rule' | 'outside' | 'runner'
			because?: string
			toolCallId?: string
	  }
	| {
			kind: 'prompt-started'
			promptId: string
			from: 'runner' | 'outside'
	  }
	| {
			kind: 'prompt-ended'
			promptId: string
			outcome: RunnerPromptOutcome
	  }
	| {
			kind: 'unsupported-request'
			method: string
	  }
	| {
			kind: 'reader-dropped'
			reason: string
	  }
	| {
			kind: 'exit'
			exit: RunnerExitFact
	  }

/** How an agent process ended: its exit code or signal, and the tail of its error output. */
export type RunnerExitFact = {
	code: number | null
	signal: string | null
	stderrTail: string
}

/** `runner attach`: one relay frame, a line each. */
export type RunnerFrame =
	| {
			schema: 1
			kind: 'frame'
			type: 'hello'
			sessionId: string
			agentPin: string
			lot: string
			station: string
			step: number | null
			round: number | null
			run: string
			historyCut: number
	  }
	| {
			schema: 1
			kind: 'frame'
			type: 'event'
			seq: number
			event: RunnerEvent
	  }
	| {
			schema: 1
			kind: 'frame'
			type: 'ack'
			id: string
			result: 'queued' | 'cancel-sent' | 'answered' | 'not-pending' | 'stopping' | 'refused'
			line?: string
	  }
	| {
			schema: 1
			kind: 'frame'
			type: 'ended'
			outcome: RunnerStationOutcome
			exit: number
	  }

/** `runner judge`: the kind and the file judged, the head read, how the run ended and what it observed. */
export type RunnerJudgement =
	| {
			schema: 1
			kind: 'judgement'
			judgementKind: string
			kindHash: string
			file: string
			fileHash: string
			head: string
			changed: boolean
			state: 'answered'
			claims: readonly RunnerSettledClaim[]
			refused?: readonly string[]
			refusedLooks: number
			observation: RunnerAcpObservation
			notRecorded?: readonly string[]
	  }
	| {
			schema: 1
			kind: 'judgement'
			judgementKind: string
			kindHash: string
			file: string
			fileHash: string
			head: string
			changed: boolean
			state: 'invalid-answer'
			faults: readonly string[]
			refused?: readonly string[]
			refusedLooks: number
			observation: RunnerAcpObservation
			notRecorded?: readonly string[]
	  }
	| {
			schema: 1
			kind: 'judgement'
			judgementKind: string
			kindHash: string
			file: string
			fileHash: string
			head: string
			changed: boolean
			state: 'failed'
			outcome: RunnerStationOutcome
			refused?: readonly string[]
			refusedLooks: number
			observation: RunnerAcpObservation
			notRecorded?: readonly string[]
	  }

/** `runner list`: the live sessions. */
export type RunnerList = {
	schema: 1
	kind: 'list'
	sessions: readonly (RunnerLiveSession | RunnerUnreachableSession)[]
}

/** A live session whose relay answered: its lot and station. */
export type RunnerLiveSession = {
	sessionId: string
	agentId: string
	pid: number
	lot: string
	station: string
	step: number | null
	round: number | null
	run: string
}

/** A tool call the agent asks leave for, with the options it offers. */
export type RunnerPermissionRequest = {
	sessionId: string
	toolCall: {
		[key: string]: unknown
	}
	options: readonly { optionId: string; name: string; kind: string }[]
}

/** What a print run observed: the vendor's own sums, so the token parts are partial and never exact. */
export type RunnerPrintObservation = {
	via: 'print'
	sessionId?: string
	servedModels: readonly string[]
	tokens: {
		input?: number
		output?: number
		cacheRead?: number
		cacheWrite?: number
		total?: number
	}
	cost?: RunnerCost
	resultText?: string
	isError: boolean
	subtype?: string
	exit: RunnerExitFact
	durationMs: number
}

/** How one prompt ended, as the session observed it. */
export type RunnerPromptOutcome =
	| {
			kind: 'ended'
			stopReason: 'end_turn' | 'max_tokens' | 'max_turn_requests' | 'refusal'
	  }
	| {
			kind: 'cancelled'
	  }
	| {
			kind: 'budget'
			stoppedBy: 'runner'
			limit: 'maxContextTokens' | 'maxTotalTokens'
	  }
	| {
			kind: 'rate-limited'
			resetsAt?: string
			pool?: string
	  }
	| {
			kind: 'sign-in-needed'
	  }
	| {
			kind: 'agent-error'
			code: number
			message: string
			errorKind?: string
	  }
	| {
			kind: 'mode-escaped'
			mode: string
	  }
	| {
			kind: 'exited'
			exit: RunnerExitFact
	  }
	| {
			kind: 'protocol-error'
			detail: string
	  }

/** A refusal of the runner: its id and the line it prints. */
export type RunnerRefusal = {
	schema: 1
	kind: 'refusal'
	refusal: string
	line: string
}

/** `runner run`: the station that ran, its end and what the run observed. */
export type RunnerRun = {
	schema: 1
	kind: 'run'
	lot: string
	station: string
	step: number | null
	round: number | null
	run: string
	via: 'acp' | 'print'
	sessionId: string | null
	agentPin: string
	outcome: RunnerStationOutcome
	exit: number
	verdict?: string
	verdictFrom?: 'station' | 'outside'
	partial: boolean
	observation: RunnerAcpObservation | RunnerPrintObservation
	outside: {
		prompts: number
		answers: number
		cancels: number
	}
}

/** One claim of a judgement's answer, with what the engine takes it for. */
export type RunnerSettledClaim = {
	line: number
	claim: string
	result: 'holds' | 'differs' | 'not-found' | 'absent'
	at?: string
	note: string
	settled: 'holds' | 'differs' | 'not-found' | 'absent' | 'unproven'
}

/** How a station run ended: a prompt outcome, or one of the run's own. */
export type RunnerStationOutcome =
	| RunnerPromptOutcome
	| {
			kind: 'stalled'
			silentMs: number
	  }
	| {
			kind: 'stopped'
			by: 'outside' | 'interrupt'
	  }
	| {
			kind: 'no-verdict'
	  }
	| {
			kind: 'outside-verdict'
	  }
	| {
			kind: 'unasked-call'
			callKind: string
	  }
	| {
			kind: 'relay-failed'
			detail: string
	  }
	| {
			kind: 'print-failed'
			detail: string
	  }

/** A live session whose relay did not answer. */
export type RunnerUnreachableSession = {
	sessionId: string
	agentId: string
	pid: number
	unreachable: string
}
