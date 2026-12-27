import { startAgent } from '../runner/start-agent.ts'
import { resolveTier } from '../runner/station/resolve-tier.ts'
import { interruptedRefusalOf } from '../runner/station/run-ending.ts'
import { settledOf } from '../runner/station/run-result.ts'
import { DIALECTE_RUNNER_AGENT_ENV } from '../runner/station/run-station.constants.ts'
import { stallWatchOf } from '../runner/station/stall-watch.ts'
import { runRefusalOf } from '../runner/station/start-refusal.ts'
import { isStationRefusal, stationRefusalOf } from '../runner/station/station-refusal.ts'
import { transcriptOf } from '../runner/station/transcript.ts'
import { judgementAnswerOf, settledClaimsOf } from './judgement-answer.ts'
import { judgementKindOf } from './judgement-kind.ts'
import { judgementPromptOf, retryPromptOf } from './judgement-prompt.ts'
import { judgementRuleOf } from './judgement-rule.ts'
import { JUDGEMENT_ACCESS, JUDGEMENT_TEXT_LIMIT } from './judgement.constants.ts'

import type { RunObservation } from '../runner/runner.types.ts'
import type { StationRunRefusal } from '../runner/station/station-run.types.ts'
import type {
	JudgementConversation,
	JudgementDeps,
	JudgementEnd,
	JudgementExchange,
	JudgementKind,
	JudgementPlan,
	JudgementReport,
	JudgementTurn,
} from './judgement.types.ts'

/**
 * One judgement of one file as one fresh session of the pinned agent: refused before any agent starts, else
 * reported. No request is ever held for a person, and nothing is recorded.
 */
export async function runJudgement(params: {
	kind: string
	file: string
	cwd: string
	deps: JudgementDeps
	onStarted(started: { kind: JudgementKind; observation: RunObservation }): void
}): Promise<JudgementReport | StationRunRefusal> {
	const { deps, onStarted } = params
	const plan = judgementPlanOf(params)
	if (isStationRefusal(plan)) return plan

	const { row } = plan
	const connection = await startAgent({
		agent: { ...row, env: { ...row.env, [DIALECTE_RUNNER_AGENT_ENV]: '1' } },
		cwd: plan.tree.root,
		clock: deps.clock,
		stateHome: deps.stateHome,
	})
	if ('refusal' in connection) {
		if (deps.interrupted()) return interruptedRefusalOf()
		return runRefusalOf({ refusal: connection, otherwise: 'agent-refused' })
	}

	let isHooked = false
	const removeHook = deps.onInterrupt(function onInterrupt() {
		isHooked = true
		void connection.stop()
	})
	function isInterrupted(): boolean {
		return isHooked || deps.interrupted()
	}
	try {
		const judged = judgementRuleOf({ repository: plan.tree.root })
		const session = await connection.openSession({
			how: 'new',
			config: {
				access: JUDGEMENT_ACCESS,
				writeRoots: [],
				sandbox: 'none',
				mcpServers: [],
				allow: [],
				deny: [],
			},
			resolved: plan.resolved,
			requires: [],
			budget: deps.bounds.budget,
			permissionRule: judged.rule,
		})
		if ('refusal' in session) {
			if (isInterrupted()) return interruptedRefusalOf()
			return runRefusalOf({ refusal: session, otherwise: 'session-not-opened' })
		}
		return await judgementOnSession({
			plan,
			deps,
			connection,
			session,
			refusedLooks: judged.refusedLooks,
			isInterrupted,
			onStarted,
		})
	} finally {
		removeHook()
		await connection.stop()
	}
}

/** What a judgement runs on, looked at in this order: the kind, the file, the work tree, the tier, the agent. */
function judgementPlanOf(params: {
	kind: string
	file: string
	cwd: string
	deps: JudgementDeps
}): JudgementPlan | StationRunRefusal {
	const { kind: name, file, cwd, deps } = params

	const bytes = deps.kindFile({ name })
	if (bytes === undefined) {
		const kinds = deps.kindNames().join(', ')
		return stationRefusalOf({ refusal: 'judgement-kind-unknown', values: { kind: name, kinds } })
	}
	const kind = judgementKindOf({ name, bytes })
	if ('faults' in kind) {
		const faults = kind.faults.join('; ')
		return stationRefusalOf({ refusal: 'judgement-kind-broken', values: { kind: name, faults } })
	}
	const subject = deps.subjectOf({ file })
	if ('why' in subject) {
		const values = { file, why: subject.why }
		return stationRefusalOf({ refusal: 'judgement-file-refused', values })
	}
	const tree = deps.treeOf({ cwd })
	if (tree === undefined) {
		return stationRefusalOf({ refusal: 'judgement-no-work-tree', values: { cwd } })
	}

	const [row] = deps.rows.acp
	if (row === undefined) throw new Error('no pinned agent row to run a judgement on')
	const tiers = deps.tiersAt({ worktree: tree.root })
	if (isStationRefusal(tiers)) return tiers
	const vocabulary = { ...deps.vocabulary, tiers }
	const resolved = resolveTier({ profile: row.profile, tier: kind.tier, vocabulary })
	if (isStationRefusal(resolved)) return resolved
	if (deps.findExecutable({ word: row.command }) === undefined) {
		const values = { command: row.command, id: row.id, version: row.adapterVersion }
		return stationRefusalOf({ refusal: 'agent-not-installed', values })
	}

	return { kind, subject, tree, row, resolved }
}

/** The judgement on its open session: the prompt, one resend for a fault of form, the report, the session closed. */
async function judgementOnSession(
	params: JudgementConversation & {
		onStarted(started: { kind: JudgementKind; observation: RunObservation }): void
	},
): Promise<JudgementReport | StationRunRefusal> {
	const { plan, session, refusedLooks, isInterrupted, onStarted } = params
	const { kind, subject, tree } = plan
	try {
		if (isInterrupted()) return interruptedRefusalOf()
		onStarted({ kind, observation: session.observation() })
		const exchange = await exchangeOf(params)
		return {
			kind,
			subject,
			tree,
			...exchange,
			refusedLooks: refusedLooks(),
			observation: session.observation(),
		}
	} finally {
		await session.close()
	}
}

/** The end of the conversation, with the faults of a first answer that was sent back. */
async function exchangeOf(conversation: JudgementConversation): Promise<JudgementExchange> {
	const { plan, session, isInterrupted } = conversation
	const { kind, subject, tree } = plan
	const transcript = transcriptOf({ session, limit: JUDGEMENT_TEXT_LIMIT })
	try {
		const prompt = judgementPromptOf({ kind, subject, repository: tree.root })
		const first = await turnOf({ ...conversation, transcript, text: prompt })
		if ('failed' in first) return { end: first.failed }
		const firstRead = judgementAnswerOf(first)
		if ('answer' in firstRead) return { end: answeredOf({ ...conversation, ...firstRead }) }

		const { faults: refused } = firstRead
		if (isInterrupted()) {
			const outcome = { kind: 'stopped', by: 'interrupt' } as const
			return { end: { state: 'failed', outcome }, refused }
		}
		const retry = retryPromptOf({ faults: refused })
		const second = await turnOf({ ...conversation, transcript, text: retry })
		if ('failed' in second) return { end: second.failed, refused }
		const secondRead = judgementAnswerOf(second)
		if ('answer' in secondRead) {
			return { end: answeredOf({ ...conversation, ...secondRead }), refused }
		}
		return { end: { state: 'invalid-answer', faults: secondRead.faults }, refused }
	} finally {
		transcript.stop()
	}
}

/** One prompt under its own stall watch: the agent's message, or the failed end of a turn not ended `end_turn`. */
async function turnOf(
	params: JudgementConversation & {
		transcript: ReturnType<typeof transcriptOf>
		text: string
	},
): Promise<JudgementTurn> {
	const { deps, connection, session, transcript, text, isInterrupted } = params
	const watch = stallWatchOf({
		session,
		connection,
		stallMs: deps.bounds.stallMs,
		clock: deps.clock,
	})
	try {
		const ended = await session.prompt({ text, from: 'runner' })
		const { outcome } = settledOf({
			reading: { outcome: ended },
			interrupted: isInterrupted(),
			stoppedByOutside: false,
			stalled: watch.stalled(),
		})
		if (outcome.kind !== 'ended' || outcome.stopReason !== 'end_turn') {
			return { failed: { state: 'failed', outcome } }
		}
		const message = transcript.prompts().at(-1)
		return { text: message?.text ?? '', cut: message?.cut === true }
	} finally {
		watch.stop()
	}
}

/** A sound answer with each claim settled. */
function answeredOf(
	params: Pick<JudgementConversation, 'plan' | 'refusedLooks'> & {
		answer: Parameters<typeof settledClaimsOf>[0]['answer']
	},
): JudgementEnd {
	const { plan, answer, refusedLooks } = params
	const claims = settledClaimsOf({
		answer,
		subject: plan.subject,
		repository: plan.tree.root,
		refusedLooks: refusedLooks(),
	})
	return { state: 'answered', claims }
}
