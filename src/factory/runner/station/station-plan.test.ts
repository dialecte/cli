/**
 * `stationPlanOf` and what it refuses: a walk station on the pinned Claude row becomes one fresh session request
 * (M-1); a tier the profile cannot resolve is refused (M-2); every other thing that stops a plan is refused with
 * its filled line (M-3). The lines are written out here, never read from the constants under test.
 */
import { NEVER_LINE } from '../../../lib/stations/station-agents.constants.ts'
import {
	PRIME_WORKTREE,
	VOCABULARY_DEFINITION_PAGE,
	primeFixtureOf,
	vocabularyFixtureOf,
} from '../__tests__/station-kit.ts'
import { stationDenyPatternsOf, stationPlanOf } from './station-plan.ts'
import { STATION_DENIED_COMMANDS } from './station-run.constants.ts'

import { describe, expect, it } from 'vitest'

import type { PrimeFixtureParams } from '../__tests__/station-kit.ts'
import type { PinnedAgent } from '../runner.types.ts'
import type { RunnerVocabulary } from './station-run.types.ts'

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

const GENERIC_ROW: PinnedAgent = { ...CLAUDE_ROW, id: 'agent-a', profile: 'acp-generic' }

const DENY_PATTERNS = [
	'Bash(git add:*)',
	'Bash(git commit:*)',
	'Bash(git push:*)',
	'Bash(git merge:*)',
	'Bash(git stash:*)',
	'Bash(git reset:*)',
	'Bash(git restore:*)',
	'Bash(git checkout --:*)',
	'Bash(rm:*)',
]

describe('stationPlanOf: a walk station on the Claude row -> a fresh session request (M-1)', () => {
	it.each<{
		name: string
		prime: PrimeFixtureParams
		step: number | null
		round: number | null
		tier: 'standard' | 'strong'
		model: 'sonnet' | 'opus'
		access: 'edit' | 'review'
		judges: boolean
		verdicts: { words: string[]; required: boolean }
	}>([
		{
			name: 'test-writer step 1 -> standard, sonnet, edit, no verdict',
			prime: { station: 'test-writer', step: 1 },
			step: 1,
			round: null,
			tier: 'standard',
			model: 'sonnet',
			access: 'edit',
			judges: false,
			verdicts: { words: [], required: false },
		},
		{
			name: 'test-reviewer step 1 -> strong, opus, review, approve or back required',
			prime: { station: 'test-reviewer', step: 1 },
			step: 1,
			round: null,
			tier: 'strong',
			model: 'opus',
			access: 'review',
			judges: true,
			verdicts: { words: ['approve', 'back'], required: true },
		},
		{
			name: 'implementer step 1 -> standard, sonnet, edit, back optional',
			prime: { station: 'implementer', step: 1 },
			step: 1,
			round: null,
			tier: 'standard',
			model: 'sonnet',
			access: 'edit',
			judges: false,
			verdicts: { words: ['back'], required: false },
		},
		{
			name: 'reviewer round 1 -> strong, opus, review, approve or fix-then-repass required',
			prime: { station: 'reviewer', round: 1 },
			step: null,
			round: 1,
			tier: 'strong',
			model: 'opus',
			access: 'review',
			judges: true,
			verdicts: { words: ['approve', 'fix-then-repass'], required: true },
		},
		{
			name: 'fixer round 1 -> standard, sonnet, edit, fixed or disagreed required',
			prime: { station: 'fixer', round: 1 },
			step: null,
			round: 1,
			tier: 'standard',
			model: 'sonnet',
			access: 'edit',
			judges: false,
			verdicts: { words: ['fixed', 'disagreed'], required: true },
		},
	])('$name', ({ prime, step, round, tier, model, access, judges, verdicts }) => {
		const station = prime.station as string
		expect(
			stationPlanOf({
				prime: primeFixtureOf(prime),
				row: CLAUDE_ROW,
				vocabulary: vocabularyFixtureOf(),
				protectedFolders: [],
			}),
		).toEqual({
			lot: 'lot-a',
			station,
			step,
			round,
			attempt: 1,
			worktree: PRIME_WORKTREE,
			open: {
				how: 'new',
				config: {
					access,
					writeRoots: [PRIME_WORKTREE],
					sandbox: 'none',
					mcpServers: [],
					allow: [],
					deny: DENY_PATTERNS,
				},
				resolved: { tier, model },
				requires: [],
				budget: { maxContextTokens: 180_000, maxTotalTokens: 8_000_000 },
				permissionRule: expect.any(Function),
			},
			prompt: expect.any(String),
			printPrompt: expect.any(String),
			verdicts,
			judges,
			vendor: 'anthropic',
			lotFolder: '/store/lot-a',
		})
	})
})

/** The kit's vocabulary whose standard tier names a model no alias reader knows. */
function unaliasedVocabularyOf(): RunnerVocabulary {
	const vocabulary = vocabularyFixtureOf()
	const { anthropic } = vocabulary.tiers.vendors
	return {
		...vocabulary,
		tiers: {
			...vocabulary.tiers,
			vendors: {
				...vocabulary.tiers.vendors,
				anthropic: { ...anthropic, tiers: { ...anthropic.tiers, standard: { model: 'Gizmo 1' } } },
			},
		},
	}
}

describe('stationPlanOf: a tier the profile cannot resolve -> tier-unresolved (M-2)', () => {
	it.each<{ name: string; row: PinnedAgent; vocabulary: RunnerVocabulary; line: string }>([
		{
			name: 'the generic profile has no tier resolution -> refused, naming the profile and the tier',
			row: GENERIC_ROW,
			vocabulary: vocabularyFixtureOf(),
			line: 'the profile acp-generic cannot resolve the tier standard to a model it offers (the personal key models may name it)',
		},
		{
			name: 'a tier-map name with no alias -> refused, naming the profile and the tier',
			row: CLAUDE_ROW,
			vocabulary: unaliasedVocabularyOf(),
			line: 'the profile claude-code cannot resolve the tier standard to a model it offers (the personal key models may name it)',
		},
	])('$name', ({ row, vocabulary, line }) => {
		expect(
			stationPlanOf({ prime: primeFixtureOf(), row, vocabulary, protectedFolders: [] }),
		).toEqual({
			refusal: 'tier-unresolved',
			line,
		})
	})
})

describe('stationPlanOf: what stops a plan -> its refusal with the filled line (M-3)', () => {
	it.each<{
		name: string
		prime: PrimeFixtureParams
		vocabulary?: RunnerVocabulary
		refusal: string
		line: string
	}>([
		{
			name: 'the walk kind is a check -> no-station-to-run',
			prime: { kind: 'check', station: null, next: 'dialecte gate lot-a' },
			refusal: 'no-station-to-run',
			line: 'the lot lot-a has no station to run now: next: dialecte gate lot-a',
		},
		{
			name: 'the walk kind is none -> no-station-to-run',
			prime: { kind: 'none', station: null, next: 'dialecte lot close lot-a' },
			refusal: 'no-station-to-run',
			line: 'the lot lot-a has no station to run now: next: dialecte lot close lot-a',
		},
		{
			name: 'a station runs already, with a then line -> station-running naming it',
			prime: { kind: 'running', thenLine: 'then: dialecte lot station lot-a end test-writer' },
			refusal: 'station-running',
			line: 'a station of the lot lot-a runs already: then: dialecte lot station lot-a end test-writer',
		},
		{
			name: 'a station runs already, no then line -> station-running naming next',
			prime: {
				kind: 'running',
				thenLine: null,
				next: 'dialecte lot station lot-a end test-writer --run r1',
			},
			refusal: 'station-running',
			line: 'a station of the lot lot-a runs already: dialecte lot station lot-a end test-writer --run r1',
		},
		{
			name: 'the station is the adjudicator, which has no envelope -> station-without-envelope',
			prime: { station: 'adjudicator', round: 1 },
			refusal: 'station-without-envelope',
			line: 'the station adjudicator has no envelope (tier, access) to run it on an agent',
		},
		{
			name: 'the stations page has no section for the station -> station-without-definition naming the page',
			prime: { station: 'test-writer', step: 1 },
			vocabulary: { ...vocabularyFixtureOf(), definitionOf: () => undefined },
			refusal: 'station-without-definition',
			line: `the running cli's stations page ${VOCABULARY_DEFINITION_PAGE} has no section test-writer: reinstall the cli`,
		},
		{
			name: 'the lot has no worktree -> no-worktree',
			prime: { station: 'test-writer', step: 1, worktree: null },
			refusal: 'no-worktree',
			line: 'the lot lot-a has no worktree to run a station in',
		},
	])('$name', ({ prime, vocabulary, refusal, line }) => {
		expect(
			stationPlanOf({
				prime: primeFixtureOf(prime),
				row: CLAUDE_ROW,
				vocabulary: vocabulary ?? vocabularyFixtureOf(),
				protectedFolders: [],
			}),
		).toEqual({ refusal, line })
	})
})

/** The session request of a station's plan on the Claude row, or the refusal of the plan. */
function openOfPlan(params: { prime: PrimeFixtureParams; protectedFolders: readonly string[] }) {
	const plan = stationPlanOf({
		prime: primeFixtureOf(params.prime),
		row: CLAUDE_ROW,
		vocabulary: vocabularyFixtureOf(),
		protectedFolders: params.protectedFolders,
	})
	return 'refusal' in plan ? undefined : plan.open
}

describe('stationPlanOf: the session request -> the denied words, an empty allow list and the station rule', () => {
	it('a reviewer plan -> denies the nine patterns and allows none', () => {
		const open = openOfPlan({ prime: { station: 'reviewer', round: 1 }, protectedFolders: [] })

		expect(open?.config).toMatchObject({ allow: [], deny: DENY_PATTERNS })
	})

	it.each<{
		name: string
		prime: PrimeFixtureParams
		toolCall: Record<string, unknown>
		answer: Record<string, unknown>
	}>([
		{
			name: 'a reviewer plan, git status -> allowed by the reviewer list',
			prime: { station: 'reviewer', round: 1 },
			toolCall: { kind: 'execute', rawInput: { command: 'git status' } },
			answer: { decision: 'allow', because: 'git-status' },
		},
		{
			name: 'a test-writer plan, git status -> held, not on its list',
			prime: { station: 'test-writer', step: 1 },
			toolCall: { kind: 'execute', rawInput: { command: 'git status' } },
			answer: { decision: 'ask', because: 'no-rule' },
		},
		{
			name: 'a test-writer plan, a write under a protected folder -> held',
			prime: { station: 'test-writer', step: 1 },
			toolCall: { kind: 'edit', locations: [{ path: `${PRIME_WORKTREE}/.husky/_/x` }] },
			answer: { decision: 'ask', because: 'protected-path' },
		},
	])('$name', ({ prime, toolCall, answer }) => {
		const open = openOfPlan({ prime, protectedFolders: [`${PRIME_WORKTREE}/.husky/_`] })

		expect(
			open?.permissionRule({ request: { sessionId: 'session-a', toolCall, options: [] } }),
		).toEqual(answer)
	})
})

describe('stationPlanOf: the two prompts -> the session one lists commands, the print one denies the shell', () => {
	it('a test-writer plan -> the list in the prompt, the denied line in the print prompt, not the reverse', () => {
		const plan = stationPlanOf({
			prime: primeFixtureOf({ station: 'test-writer', step: 1 }),
			row: CLAUDE_ROW,
			vocabulary: vocabularyFixtureOf(),
			protectedFolders: [],
		})

		expect(
			['prompt', 'printPrompt'].map(function saidBy(name) {
				const text = String(Reflect.get(plan, name))
				return {
					name,
					lists: text.includes('run without asking'),
					denies: text.includes('Shell commands are denied in this run: use your file tools.'),
				}
			}),
		).toEqual([
			{ name: 'prompt', lists: true, denies: false },
			{ name: 'printPrompt', lists: false, denies: true },
		])
	})
})

describe('the denied words -> words the stations are told never to run, one list for the session', () => {
	it('each denied entry -> its verb word occurs as a whole word in the never line', () => {
		expect(
			STATION_DENIED_COMMANDS?.map(function verbFoundOf(entry) {
				const [program, subcommand] = entry.split(' ')
				const verb = program === 'git' ? subcommand : program
				return { verb, isNamed: new RegExp(`\\b${verb}\\b`, 'u').test(NEVER_LINE) }
			}),
		).toEqual(
			['add', 'commit', 'push', 'merge', 'stash', 'reset', 'restore', 'checkout', 'rm'].map(
				(verb) => ({ verb, isNamed: true }),
			),
		)
	})

	it('the deny patterns -> each denied entry as a tool pattern, the list the plan denies', () => {
		expect(stationDenyPatternsOf()).toEqual(DENY_PATTERNS)
	})
})
