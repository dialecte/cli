import { setOption } from './apply-settings.ts'
import { JSON_RPC_CONNECTION_CLOSED } from './json-rpc.constants.ts'
import { promptOutcomeOf } from './prompt-outcome.ts'
import { ACP_METHODS } from './start-agent.constants.ts'
import { turnsStateOf } from './turns-state.ts'

import type { JsonRpcAnswer, JsonRpcConnection } from './json-rpc.types.ts'
import type { PromptRecord } from './observation.types.ts'
import type {
	PromptTurns,
	PromptTurnsParams,
	QueuedPrompt,
	Turn,
	TurnsState,
} from './runner-session.types.ts'
import type { ExitFact, PromptOutcome } from './runner.types.ts'
import type { VendorProfile } from './session-options.types.ts'

/**
 * The prompts of a session, one in flight and the rest queued in the order asked (R18). A cancel ends the one in
 * flight and every queued one `cancelled`, the queued ones unsent (R11); a mode left mid-turn cancels it as
 * `mode-escaped` and the mode is set back before the next prompt (R4); a context over budget cancels it as `budget`,
 * a total over budget refuses the next prompt unsent; the agent exiting ends it `exited` (R12).
 */
export function promptTurnsOf(params: PromptTurnsParams): PromptTurns {
	const state = turnsStateOf()
	const queue = promptQueueOf({ run: (entry) => runTurn({ params, state, entry }) })

	/** Cancels the turn in flight, naming why on the turn when it is the runner's own reason. */
	function stopTurn(because: Partial<Turn>): void {
		const turn = state.inFlight()
		if (turn === undefined) return
		Object.assign(turn, because, { cancelRequested: true })
		params.sendCancel()
	}

	return {
		prompt({ text, from }) {
			return new Promise<PromptOutcome>(function enqueue(resolve) {
				queue.push({ text, from, finish: resolve })
			})
		},
		async cancel() {
			for (const entry of queue.takeAll()) {
				entry.finish(state.record({ outcome: { kind: 'cancelled' } }))
				state.stampOutcome(params.clock.now())
			}
			stopTurn({})
		},
		modeEscaped({ mode }) {
			state.setEscapedMode(state.escapedMode() ?? mode)
			if (state.inFlight()?.escapedMode !== undefined) return
			stopTurn({ escapedMode: mode })
		},
		budgetExceeded({ limit }) {
			if (state.inFlight()?.budgetLimit !== undefined) return
			stopTurn({ budgetLimit: limit })
		},
		faulted({ detail }) {
			state.inFlight()?.interrupt({ kind: 'protocol-error', detail })
		},
		sentPrompts: state.sentPrompts,
		records: state.records,
		running: () => state.inFlight() !== undefined,
		lastOutcomeAt: state.lastOutcomeAt,
	}
}

/** One turn: started and ended events around the record of its outcome, then the prompt's caller answered. */
async function runTurn(each: {
	params: PromptTurnsParams
	state: TurnsState
	entry: QueuedPrompt
}): Promise<void> {
	const { params, state, entry } = each
	const promptId = state.nextPromptId()
	const turn = newTurn()
	state.setInFlight(turn)
	params.onPromptStarted({ promptId, from: entry.from })
	let outcome: PromptOutcome
	try {
		const decided = await recordOf({ params, state, turn, text: entry.text })
		outcome = state.record(decided)
	} finally {
		state.setInFlight(undefined)
	}
	params.onPromptEnded({ promptId, outcome })
	state.stampOutcome(params.clock.now())
	entry.finish(outcome)
}

/** What the turn ends as: refused unsent over the total budget, after the mode was set back, sent and answered. */
async function recordOf(each: {
	params: PromptTurnsParams
	state: TurnsState
	turn: Turn
	text: string
}): Promise<PromptRecord> {
	const { params, state, turn, text } = each
	const { rpc, sessionId, profile, exited } = params
	const limit = params.refusedBy()
	if (limit !== undefined) return { outcome: { kind: 'budget', stoppedBy: 'runner', limit } }
	const escaped = state.escapedMode()
	if (
		escaped !== undefined &&
		!(await modeReset({ rpc, sessionId, profile, modeOptionId: params.modeOptionId }))
	)
		return { outcome: { kind: 'mode-escaped', mode: escaped } }
	state.setEscapedMode(undefined)
	if (turn.cancelRequested) return { outcome: { kind: 'cancelled' } }
	state.countSent()
	const answered = rpc
		.request({
			method: ACP_METHODS.sessionPrompt,
			params: { sessionId, prompt: [{ type: 'text', text }] },
		})
		.then(function recordOfAnswer(answer) {
			return turnRecordOf({ answer, turn, exited })
		})
	const interrupted = turn.interrupted.then((outcome): PromptRecord => ({ outcome }))
	return Promise.race([answered, interrupted])
}

function newTurn(): Turn {
	let interrupt: (outcome: PromptOutcome) => void = () => {}
	const interrupted = new Promise<PromptOutcome>(function wait(resolve) {
		interrupt = resolve
	})
	return { cancelRequested: false, interrupt, interrupted }
}

/** Sets the mode back to the asked one; false when the agent does not show it set. */
async function modeReset(params: {
	rpc: JsonRpcConnection
	sessionId: string
	profile: VendorProfile
	modeOptionId: string
}): Promise<boolean> {
	const { rpc, sessionId, profile, modeOptionId } = params
	const set = await setOption({
		rpc,
		sessionId,
		id: modeOptionId,
		value: profile.askMode,
	})
	return !('refusal' in set)
}

/**
 * What a prompt's answer ends the turn as, with its result when the agent answered with one: `exited` when the
 * connection closed under it, `mode-escaped` or `budget` over a cancel the runner asked for.
 */
async function turnRecordOf(params: {
	answer: JsonRpcAnswer
	turn: Turn
	exited: Promise<ExitFact>
}): Promise<PromptRecord> {
	const { answer, turn, exited } = params
	if ('error' in answer && answer.error.code === JSON_RPC_CONNECTION_CLOSED)
		return { outcome: { kind: 'exited', exit: await exited } }
	const outcome = promptOutcomeOf({ answer })
	const result = 'result' in answer ? { result: answer.result } : {}
	if (outcome.kind === 'cancelled' && turn.escapedMode !== undefined)
		return { outcome: { kind: 'mode-escaped', mode: turn.escapedMode }, ...result }
	const stopped = outcome.kind === 'cancelled' || outcome.kind === 'ended'
	if (stopped && turn.budgetLimit !== undefined)
		return { outcome: { kind: 'budget', stoppedBy: 'runner', limit: turn.budgetLimit }, ...result }
	return { outcome, ...result }
}

/** Prompts run one after the other: `push` starts the run when none is draining, `takeAll` empties the line. */
function promptQueueOf(params: { run(entry: QueuedPrompt): Promise<void> }) {
	const waiting: QueuedPrompt[] = []
	let draining = false

	async function drain(): Promise<void> {
		draining = true
		try {
			for (let entry = waiting.shift(); entry !== undefined; entry = waiting.shift())
				await params.run(entry)
		} finally {
			draining = false
		}
	}

	return {
		push(entry: QueuedPrompt): void {
			waiting.push(entry)
			if (!draining) void drain()
		},
		takeAll(): QueuedPrompt[] {
			return waiting.splice(0)
		},
	}
}
