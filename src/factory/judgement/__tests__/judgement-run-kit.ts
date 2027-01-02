/** What the judgement run cases share: a run ready on the fake agent, its turns, and what stops it. */
import { join } from 'node:path'

import { createFakeClock } from '../../../../test/fake-clock.ts'
import { createSystemClock } from '../../../lib/progress/system-clock.ts'
import { eventually, promptTextsOf } from '../../runner/__tests__/chat-kit.ts'
import { fakeClaudeRowOf } from '../../runner/__tests__/fake-agent-row.ts'
import { shortStateHome } from '../../runner/__tests__/relay-kit.ts'
import { vocabularyFixtureOf } from '../../runner/__tests__/station-kit.ts'
import { FIRST_USAGE } from '../../runner/__tests__/usage-kit.ts'
import { RUN_BUDGET } from '../../runner/run-budget.constants.ts'
import { JSON_RPC_RATE_LIMITED } from '../../runner/runner.constants.ts'
import { runJudgement } from '../run-judgement.ts'
import { claimOf, judgedFoldersOf, sha256Of, shippedKindBytesOf } from './judgement-kit.ts'

import { expect, onTestFinished } from 'vitest'

import type {
	FakeAcpScript,
	FakeTurn,
	FakeTurnStep,
} from '../../runner/__tests__/fake-acp-script.types.ts'
import type { KeepRunParams } from '../judgement-run-record.types.ts'
import type { JudgementDeps } from '../judgement.types.ts'
import type { Claim } from './judgement-kit.ts'

const PERMISSION_OPTIONS = [
	{ optionId: 'yes', name: 'Allow', kind: 'allow_once' },
	{ optionId: 'no', name: 'Reject', kind: 'reject_once' },
]

export function asked(toolCall: { kind: string; rawInput?: unknown; path?: string }): FakeTurnStep {
	const { kind, rawInput, path } = toolCall
	return {
		kind: 'permission',
		options: PERMISSION_OPTIONS,
		toolCall: {
			title: 'a tool',
			kind,
			...(rawInput !== undefined && { rawInput }),
			...(path !== undefined && { locations: [{ path }] }),
		},
	}
}

export function endingTurnOf(stopReason: string): FakeTurn {
	const claims = [claimOf({ at: 'src/ended.ts:2' })]
	return {
		steps: [{ kind: 'chunk', text: answerTextOf(claims) }],
		end: { kind: 'result', stopReason },
	}
}

export const JUDGED_TEXT = 'first\nsecond\nthird\n'

/** An agent's message holding these claims as its answer. */
export function answerTextOf(claims: readonly Claim[]): string {
	return `Read.\n\n\`\`\`json\n${JSON.stringify({ claims })}\n\`\`\``
}

/** One turn: the steps, then the message, ending with `usage` served by `model-s`. */
export function messageTurnOf(params: {
	text: string
	steps?: readonly FakeTurnStep[]
	usage?: typeof FIRST_USAGE
}): FakeTurn {
	const { text, steps = [], usage = FIRST_USAGE } = params
	return {
		steps: [...steps, { kind: 'chunk', text }],
		end: {
			kind: 'result',
			stopReason: 'end_turn',
			usage,
			modelUsage: [{ model: 'model-s', token_count: 1 }],
		},
	}
}

export type JudgedFolders = ReturnType<typeof judgedFoldersOf>

export type RunCase = {
	turns?: (folders: JudgedFolders) => readonly FakeTurn[]
	script?: Partial<FakeAcpScript>
	/** What the case changes of the deps. */
	deps?: (base: JudgementDeps) => Partial<JudgementDeps>
	kind?: string
	file?: string
}

/** A `keepRun` that keeps a list: each call's params in order, the `n`th answered as `kept-n` of December. */
export function keptRunsOf() {
	const kept: KeepRunParams[] = []
	function keepRun(params: KeepRunParams) {
		kept.push(params)
		return { id: `kept-${kept.length}`, month: '2026-12' }
	}
	return { kept, keepRun }
}

/** A judgement ready to run on the fake agent, from `src` of its repository; `run` turns nothing into a value. */
export function judgementRunOf(params: RunCase = {}) {
	const { turns, script, deps: change, kind = 'design-facts', file = 'DESIGN-A.md' } = params
	const folders = judgedFoldersOf()
	const home = shortStateHome()
	const fake = fakeClaudeRowOf({
		script: { ...script, turns: turns?.(folders) ?? [] },
	})
	onTestFinished(function removeAgent() {
		fake.dispose()
		home.dispose()
	})
	const subject = {
		name: 'DESIGN-A.md',
		hash: sha256Of(JUDGED_TEXT),
		text: JUDGED_TEXT,
	}
	const tree = {
		root: folders.repository,
		head: 'a'.repeat(40),
		changed: false,
	}
	const bytes = shippedKindBytesOf({ name: 'design-facts' }) ?? Buffer.from('')
	const { kept, keepRun } = keptRunsOf()
	const base: JudgementDeps = {
		keepRun,
		vocabulary: vocabularyFixtureOf(),
		tiersAt: () => vocabularyFixtureOf().tiers,
		findExecutable: ({ word }) => word,
		rows: { acp: [fake.row], print: [] },
		clock: createSystemClock(),
		stateHome: { environment: home.env },
		bounds: { stallMs: 5_000, budget: RUN_BUDGET },
		onInterrupt: () => () => undefined,
		interrupted: () => false,
		kindFile: ({ name }) => (name === 'design-facts' ? bytes : undefined),
		kindNames: () => ['design-facts', 'other-kind'],
		subjectOf: () => subject,
		treeOf: () => tree,
	}
	const deps = { ...base, ...change?.(base) }
	const started: unknown[] = []
	function run() {
		return runJudgement({
			kind,
			file,
			cwd: join(folders.repository, 'src'),
			deps,
			onStarted: (each) => void started.push(each),
		})
	}
	return { run, fake, folders, subject, tree, bytes, started, kept }
}

/** A turn that says nothing until the runner cancels it. */
export const SILENT_TURN: FakeTurn = {
	steps: [{ kind: 'wait-for-cancel' }],
	end: { kind: 'cancelled' },
}

/**
 * A run on a fake clock whose last turn is silent: the time passes the stall bound only once the agent has that
 * turn's prompt, the stall timer armed before it was sent. The wait has no bound of its own, and ends with a run that
 * ends before the prompt.
 */
export function silentRunOf(params: { turns: readonly FakeTurn[] }) {
	const { turns } = params
	const clock = createFakeClock()
	const stallMs = 200
	const judged = judgementRunOf({
		turns: () => turns,
		deps: (base) => ({ clock, bounds: { ...base.bounds, stallMs } }),
	})
	const { fake, kept } = judged
	async function run() {
		let isOver = false
		function over(): void {
			isOver = true
		}
		const running = judged.run()
		void running.then(over, over)
		await eventually({
			check: () => isOver || promptTextsOf(fake).length === turns.length,
			milliseconds: Number.POSITIVE_INFINITY,
		})
		clock.advance(stallMs)
		return running
	}
	return { run, fake, kept }
}

/** Each thing that stops a run before its agent, from the last one looked at to the first. */
export const NOT_INSTALLED: RunCase = {
	deps: () => ({ findExecutable: () => undefined }),
}
export function noTierDepsOf(base: JudgementDeps) {
	const vocabulary = { ...base.vocabulary, modelAlias: () => undefined }
	return { findExecutable: () => undefined, vocabulary }
}
export function noTreeDepsOf(base: JudgementDeps) {
	return { ...noTierDepsOf(base), treeOf: () => undefined }
}
export function noFileDepsOf(base: JudgementDeps) {
	return { ...noTreeDepsOf(base), subjectOf: () => ({ why: 'it is empty' }) }
}

export const TIER_LINE =
	'the profile claude-code cannot resolve the tier standard to a model it offers (the personal key models may name it)'

export const UNKNOWN_KIND = {
	refusal: 'judgement-kind-unknown',
	line: 'there is no judgement kind nope: the kinds are design-facts, other-kind',
}

export function brokenKindOf() {
	return Buffer.from(
		'---\nname: design-facts\ndescription: d\ntier: slow\naccess: read\nside: lot\n---\n{text}\n',
	)
}

export const OTHER_VERSION: Partial<FakeAcpScript> = {
	initialize: {
		protocolVersion: 1,
		agentInfo: { name: 'a', version: '9' },
		agentCapabilities: {},
	},
}
export const ASKS_SIGN_IN: Partial<FakeAcpScript> = {
	session: {
		sessionId: 's',
		models: [],
		model: 'x',
		modes: ['default'],
		mode: 'default',
		authRequiredOnNew: 'no',
	},
}
export const NO_SUCH_MODEL: Partial<FakeAcpScript> = {
	session: {
		sessionId: 's',
		models: [{ value: 'haiku' }],
		model: 'haiku',
		modes: ['default'],
		mode: 'default',
	},
}

const USED_UP: FakeTurn = {
	steps: [{ kind: 'usage', used: 2_000, size: 200_000 }],
	end: { kind: 'result', stopReason: 'end_turn' },
}

/** The ends of a first turn that fail a run. */
export const FIRST_PROMPT_FAILURES: {
	name: string
	turns: readonly FakeTurn[]
	bounds?: Partial<JudgementDeps['bounds']>
	outcome: Record<string, unknown>
}[] = [
	{
		name: 'a context over the budget',
		turns: [USED_UP],
		bounds: { budget: { ...RUN_BUDGET, maxContextTokens: 1_000 } },
		outcome: { kind: 'budget', stoppedBy: 'runner', limit: 'maxContextTokens' },
	},
	{
		name: 'a rate limit',
		turns: [
			{
				steps: [],
				end: { kind: 'error', code: JSON_RPC_RATE_LIMITED, message: 'no' },
			},
		],
		outcome: { kind: 'rate-limited' },
	},
	{
		name: 'an agent that exits',
		turns: [{ steps: [], end: { kind: 'exit', code: 1 } }],
		outcome: { kind: 'exited', exit: expect.objectContaining({ code: 1 }) },
	},
	{
		name: 'a sound answer on a turn that ran out of tokens',
		turns: [endingTurnOf('max_tokens')],
		outcome: { kind: 'ended', stopReason: 'max_tokens' },
	},
	{
		name: 'a sound answer on a turn the model refused',
		turns: [endingTurnOf('refusal')],
		outcome: { kind: 'ended', stopReason: 'refusal' },
	},
]

/** The ends of the second turn, after a fault of form. */
export const SECOND_PROMPT_FAILURES: {
	name: string
	second: FakeTurn
	outcome: Record<string, unknown>
}[] = [
	{
		name: 'the agent exiting',
		second: { steps: [], end: { kind: 'exit', code: 1 } },
		outcome: { kind: 'exited' },
	},
	{
		name: 'a sound answer on a turn that ran out of tokens',
		second: endingTurnOf('max_tokens'),
		outcome: { kind: 'ended', stopReason: 'max_tokens' },
	},
	{
		name: 'a sound answer on a turn the model refused',
		second: endingTurnOf('refusal'),
		outcome: { kind: 'ended', stopReason: 'refusal' },
	},
]
