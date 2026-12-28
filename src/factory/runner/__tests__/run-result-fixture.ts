/** What the station-words and run-outcome cases share: a plan, an observation and a result written out, never built by the code under test. */
import { RUN_BUDGET } from '../run-budget.constants.ts'

import type { RunObservation } from '../runner.types.ts'
import type { StationPlan, StationRunResult } from '../station/station-run.types.ts'

/** A run observation of the Claude row: `standard` tier on `sonnet`, one served model, four token parts, a cost. */
export function runObservationOf(params: Partial<RunObservation> = {}): RunObservation {
	return {
		askedTier: 'standard',
		agentPin: 'claude-agent-acp@0.118.1',
		protocolVersion: 1,
		sessionId: 'session-claude',
		how: 'new',
		setModel: 'sonnet',
		servedModels: ['sonnet'],
		tokens: { input: 100, output: 20, cacheRead: 3000, cacheWrite: 400, total: 3520 },
		cost: { amount: 0.0000004, currency: 'USD' },
		prompts: 1,
		outcomes: [],
		durationMs: 12345,
		partial: false,
		...params,
	}
}

/** A plan of `lot-a` at test-writer step 1, attempt 1, on the Claude vendor; `params` change any field but the open request. */
export function stationPlanFixtureOf(params: Partial<Omit<StationPlan, 'open'>> = {}): StationPlan {
	return {
		lot: 'lot-a',
		station: 'test-writer',
		step: 1,
		round: null,
		attempt: 1,
		worktree: '/work/lot-a',
		lotFolder: '/store/lot-a',
		open: {
			how: 'new',
			config: {
				access: 'edit',
				writeRoots: ['/work/lot-a'],
				sandbox: 'none',
				mcpServers: [],
				allow: [],
				deny: [],
			},
			resolved: { tier: 'standard', model: 'sonnet' },
			requires: [],
			budget: RUN_BUDGET,
			permissionRule: () => ({ decision: 'ask' }),
		},
		prompt: 'the prompt',
		printPrompt: 'the print prompt',
		verdicts: { words: [], required: false },
		judges: false,
		vendor: 'anthropic',
		...params,
	}
}

/** A result of an acp run that ended well on its own prompt: `params` change any field. */
export function stationRunResultOf(params: Partial<StationRunResult> = {}): StationRunResult {
	return {
		via: 'acp',
		outcome: { kind: 'ended', stopReason: 'end_turn' },
		exit: 0,
		observation: runObservationOf(),
		outside: { prompts: 0, answers: 0, cancels: 0 },
		partial: false,
		...params,
	}
}
