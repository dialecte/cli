import { eventHubOf } from './event-hub.ts'
import { budgetTokensOf, budgetVerdictOf, observationOf } from './observation.ts'
import { permissionDeskOf } from './permission-desk.ts'
import { PROFILES } from './profiles/profiles.constants.ts'
import { promptTurnsOf } from './prompt-turns.ts'
import { CLOSE_WAIT_MILLISECONDS } from './runner.constants.ts'
import { sessionSinkOf } from './session-sink.ts'
import { ACP_METHODS } from './start-agent.constants.ts'

import type { JsonRpcConnection } from './json-rpc.types.ts'
import type { ObservationIdentity, PromptRecord, UsageUpdateFact } from './observation.types.ts'
import type { PromptTurns, SessionOfParams } from './runner-session.types.ts'
import type {
	AgentCapabilities,
	CloseReport,
	ExitFact,
	PromptOutcome,
	RunBudget,
	RunObservation,
	RunnerSession,
} from './runner.types.ts'
import type { VendorProfile } from './session-options.types.ts'

/**
 * Closes an agent's session: `session/close` when the agent can, answered or not within the wait. True when it
 * answered without an error.
 */
export async function closeAgentSession(params: {
	rpc: JsonRpcConnection
	capabilities: AgentCapabilities
	sessionId: string
}): Promise<boolean> {
	const { rpc, capabilities, sessionId } = params
	if (!capabilities.close) return false
	let timer: NodeJS.Timeout | undefined
	const waited = new Promise<false>(function waitOut(resolve) {
		timer = setTimeout(() => resolve(false), CLOSE_WAIT_MILLISECONDS)
	})
	const answered = rpc
		.request({ method: ACP_METHODS.sessionClose, params: { sessionId } })
		.then(function isAnswered(answer) {
			return !('error' in answer)
		})
	try {
		return await Promise.race([answered, waited])
	} finally {
		clearTimeout(timer)
	}
}

/**
 * The session handed out once opened and its settings read back: the chat seam of it. The agent's updates, notices
 * and requests reach the readers as events; the prompts run one at a time (`promptTurnsOf`); what the protocol
 * carried is observed (`observerOf`) and the run budget enforced (design SO4-A section 4).
 */
export function sessionOf(params: SessionOfParams): RunnerSession {
	const { agent, rpc, capabilities, open, sessionId, lock } = params
	const { inbox, exited, clock, sampleTree, stopAgent } = params
	const profile = PROFILES[agent.profile]
	const hub = eventHubOf()
	const desk = permissionDeskOf({ sessionId, rule: open.permissionRule, emit: hub.emit })
	const turns = promptTurnsOf({
		rpc,
		sessionId,
		profile,
		modeOptionId: params.applied.modeOptionId,
		exited,
		clock,
		refusedBy: () => refusedLimitOf({ budget: open.budget, records: turns.records() }),
		sendCancel() {
			rpc.notify({ method: ACP_METHODS.sessionCancel, params: { sessionId } })
			desk.cancelAll()
		},
		onPromptStarted(each) {
			sampleTree()
			hub.emit({ kind: 'prompt-started', ...each })
		},
		onPromptEnded(each) {
			sampleTree()
			hub.emit({ kind: 'prompt-ended', ...each })
		},
	})
	const observer = observerOf({ params, profile, turns })
	const detach = inbox.attach({
		sessionId,
		sink: sessionSinkOf({ profile, hub, desk, turns, onUsage: observer.onUsage, stopAgent }),
	})

	exited.then(function onExit(fact) {
		observer.onExit(fact)
		hub.emit({ kind: 'exit', exit: fact })
		desk.clear()
		detach()
		lock.release()
	})

	let closing: Promise<CloseReport> | undefined
	async function closeOnce(): Promise<CloseReport> {
		await turns.cancel()
		const closed = await closeAgentSession({ rpc, capabilities, sessionId })
		detach()
		lock.release()
		return { closed }
	}

	return {
		sessionId,
		how: open.how,
		/** After the close nothing is sent: the prompt ends `cancelled`. */
		prompt(each) {
			if (closing !== undefined) return Promise.resolve<PromptOutcome>({ kind: 'cancelled' })
			return turns.prompt(each)
		},
		cancel: turns.cancel,
		answerPermission: desk.answer,
		pendingPermissions: desk.pending,
		subscribe: hub.subscribe,
		observation: observer.observation,
		/** Closes once: a second close, or the connection's stop after it, sends nothing more. */
		close() {
			closing ??= closeOnce()
			return closing
		},
	}
}

/** The limit the prompts so far are over for the next one: the session total (a context bounds one turn). */
function refusedLimitOf(params: {
	budget: RunBudget
	records: readonly PromptRecord[]
}): keyof RunBudget | undefined {
	const [over] = budgetVerdictOf({
		budget: params.budget,
		totalTokens: budgetTokensOf({ records: params.records }),
	})
	return over
}

/**
 * What a session observes of its agent: the usage updates (a context over `maxContextTokens` stops the turn in
 * flight as `budget`), the exit, and the observation of it all.
 */
function observerOf(each: { params: SessionOfParams; profile: VendorProfile; turns: PromptTurns }) {
	const { params, profile, turns } = each
	const updates: UsageUpdateFact[] = []
	const startedAt = params.clock.now()
	let exit: ExitFact | undefined
	return {
		onUsage(fact: UsageUpdateFact): void {
			updates.push(fact)
			const over = budgetVerdictOf({ budget: params.open.budget, context: fact, totalTokens: 0 })
			if (over.includes('maxContextTokens')) turns.budgetExceeded({ limit: 'maxContextTokens' })
		},
		onExit(fact: ExitFact): void {
			exit = fact
		},
		observation(): RunObservation {
			return observationOf({
				identity: identityOf(params),
				profile,
				prompts: turns.sentPrompts(),
				records: turns.records(),
				updates,
				running: turns.running(),
				exit,
				durationMs: (turns.lastOutcomeAt() ?? startedAt) - startedAt,
			})
		},
	}
}

/** What the session asked and applied, as the observation states it. */
function identityOf(params: SessionOfParams): ObservationIdentity {
	const { agent, protocolVersion, open, sessionId, applied } = params
	return {
		askedTier: open.resolved.tier,
		agentPin: `${agent.id}@${agent.adapterVersion}`,
		protocolVersion,
		sessionId,
		how: open.how,
		setModel: applied.model,
		...(applied.effort === undefined ? {} : { setEffort: applied.effort }),
		mode: applied.mode,
	}
}
