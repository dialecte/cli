/**
 * The plan and start words of an independent-reviewer station: neither step nor round, the reviewer's required
 * verdicts (M-10). Every line and word is written out here, never read from the constants under test.
 */
import { runObservationOf } from '../__tests__/run-result-fixture.ts'
import { primeFixtureOf, vocabularyFixtureOf } from '../__tests__/station-kit.ts'
import { stationPlanOf } from './station-plan.ts'
import { stationStartWordsOf } from './station-words.ts'

import { describe, expect, it } from 'vitest'

import type { PinnedAgent } from '../runner.types.ts'

const CLAUDE_ROW: PinnedAgent = {
	schema: 1,
	id: 'claude-agent-acp',
	command: 'claude-agent-acp',
	args: [],
	env: { CLAUDE_AGENT_ACP_PROTOCOL: 'v1' },
	adapterVersion: '0.118.1',
	protocolVersion: 1,
	profile: 'claude-code',
	expects: ['load', 'resume', 'close', 'list'],
}

function planOfIndependentReviewer() {
	return stationPlanOf({
		prime: primeFixtureOf({ station: 'independent-reviewer', step: null }),
		row: CLAUDE_ROW,
		vocabulary: vocabularyFixtureOf(),
		protectedFolders: [],
	})
}

describe('stationPlanOf: an independent-reviewer prime -> a plan, a prompt and start words with no position', () => {
	it('neither step nor round -> a strong review plan that judges, with the required verdicts and no position in the prompt', () => {
		expect(planOfIndependentReviewer()).toMatchObject({
			station: 'independent-reviewer',
			step: null,
			round: null,
			judges: true,
			verdicts: { words: ['approve', 'fix-then-repass'], required: true },
			open: {
				resolved: { tier: 'strong', model: 'opus' },
				config: { access: 'review' },
			},
			prompt: expect.stringMatching(
				/^You run the `independent-reviewer` station of the lot lot-a, attempt 1\.\n/u,
			),
		})
	})

	it('its start words -> neither --step nor --round', () => {
		const plan = planOfIndependentReviewer()
		const observation = runObservationOf({ askedTier: 'strong', setModel: 'opus' })

		expect('refusal' in plan ? plan : stationStartWordsOf({ plan, observation })).toEqual([
			'--attempt',
			'1',
			'--executor',
			'command',
			'--tier',
			'strong',
			'--model',
			'opus',
			'--vendor',
			'anthropic',
			'--session',
			'session-claude',
			'--agent',
			'runner claude-agent-acp@0.118.1',
		])
	})
})
