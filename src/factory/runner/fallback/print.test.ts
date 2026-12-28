/**
 * The pure parts of the print fallback: the agent's words, what its output says, and the words of its start and end
 * (F-1a, F-1b, F-1c, F-2, F-7). Every word is written out here, never read from the constants under test.
 */
import { stationPlanFixtureOf, stationRunResultOf } from '../__tests__/run-result-fixture.ts'
import { vocabularyFixtureOf } from '../__tests__/station-kit.ts'
import { printWordsOf } from '../profiles/claude-code-print.ts'
import { printStartWordsOf, stationEndWordsOf } from '../station/station-words.ts'
import { printObservationOf } from './print-observation.ts'

import { describe, expect, it } from 'vitest'

import type { ResolvedTier, VendorProfileId } from '../runner.types.ts'
import type { SessionConfig } from '../session-options.types.ts'
import type { StationPlan, StationRunResult } from '../station/station-run.types.ts'
import type { PrintObservation } from './print-agent.types.ts'

const SONNET: ResolvedTier = { tier: 'standard', model: 'sonnet' }
const SONNET_HIGH: ResolvedTier = { ...SONNET, effort: 'high' }

const AGENT_TEXT = 'runner claude-print; print fallback: tokens not exact, shell commands denied'

function configOf(params: Partial<SessionConfig> = {}): SessionConfig {
	return {
		access: 'edit',
		writeRoots: ['/work/lot-a'],
		sandbox: 'none',
		mcpServers: [],
		allow: [],
		deny: [],
		...params,
	}
}

const LOT_FOLDERS = ['/store/lot-a']
const TWO_FOLDERS = ['/store/lot a', '/store/b, "c"']
const EDIT_TOOLS = 'Read,Write,Edit,Glob,Grep,Skill'
const EDIT_ALLOWED = 'Read,Edit(/**),Glob,Grep,Skill'

/** The settings handed over, parsed, with `readFolders` as the only paths readable outside. */
function settingsOf(readFolders: readonly string[]): Record<string, unknown> {
	return {
		permissions: {
			ask: ['Bash'],
			blockReadsOutsideWorkingDirectories: true,
			blockWritesOutsideWorkingDirectories: true,
			blockReadsExemptPaths: readFolders,
		},
		disableSkillShellExecution: true,
		autoMemoryEnabled: false,
		disableClaudeAiConnectors: true,
		enableArtifact: false,
	}
}

/** The words of a config; `form` and `model` follow `-p`. */
function wordsOf(params: {
	form?: string[]
	model?: string[]
	readFolders?: readonly string[]
	tools?: string
	allowed?: string
	denied?: string
}): unknown[] {
	return [
		'-p',
		...(params.form ?? ['--output-format', 'json']),
		...(params.model ?? ['--model', 'sonnet']),
		'--permission-mode',
		'default',
		'--setting-sources',
		'',
		'--settings',
		settingsOf(params.readFolders ?? LOT_FOLDERS),
		'--strict-mcp-config',
		'--tools',
		params.tools ?? EDIT_TOOLS,
		'--allowedTools',
		params.allowed ?? EDIT_ALLOWED,
		'--disallowedTools',
		params.denied ?? 'Bash,EnterPlanMode',
	]
}

/** The words with the settings text parsed; a refusal as it is. */
function readableOf(words: ReturnType<typeof printWordsOf>): unknown {
	if ('refusal' in words) return words
	return words.map((word, index) => (words[index - 1] === '--settings' ? JSON.parse(word) : word))
}

describe('printWordsOf: a station config -> the words of the print form (F-1a, F-1c)', () => {
	it.each<{
		name: string
		resolved?: ResolvedTier
		config?: Partial<SessionConfig>
		readFolders?: readonly string[]
		output?: 'json' | 'stream-json'
		words: unknown[]
	}>([
		{
			name: 'edit access -> both blocks, no MCP server, writes approved in the session folder only',
			words: wordsOf({}),
		},
		{
			name: 'review access -> no Edit offered or approved, the blocks and MCP words kept',
			config: { access: 'review' },
			words: wordsOf({ tools: 'Read,Glob,Grep,Skill', allowed: 'Read,Glob,Grep,Skill' }),
		},
		{
			name: 'Write denied -> not offered and named denied, the Edit rule kept',
			config: { deny: ['Write'] },
			words: wordsOf({
				tools: 'Read,Edit,Glob,Grep,Skill',
				denied: 'Bash,Write,EnterPlanMode',
			}),
		},
		{
			name: 'Edit denied -> no write approved',
			config: { deny: ['Edit'] },
			words: wordsOf({
				tools: 'Read,Write,Glob,Grep,Skill',
				allowed: 'Read,Glob,Grep,Skill',
				denied: 'Bash,Edit,EnterPlanMode',
			}),
		},
		{
			name: 'a tier with an effort -> --effort after --model',
			resolved: SONNET_HIGH,
			words: wordsOf({ model: ['--model', 'sonnet', '--effort', 'high'] }),
		},
		{
			name: 'two read folders with a space, a comma and a quote -> both kept as given',
			readFolders: TWO_FOLDERS,
			words: wordsOf({ readFolders: TWO_FOLDERS }),
		},
		{
			name: 'the stream form asked -> stream-json with --verbose, the rest as edit access',
			output: 'stream-json',
			words: wordsOf({ form: ['--output-format', 'stream-json', '--verbose'] }),
		},
	])(
		'$name',
		({ resolved = SONNET, config, readFolders = LOT_FOLDERS, output = 'json', words }) => {
			const said = printWordsOf({
				profile: 'claude-code',
				resolved,
				config: configOf(config),
				readFolders,
				output,
			})

			expect(readableOf(said)).toEqual(words)
		},
	)
})

describe('printWordsOf: a config the print form cannot carry -> refused (F-1b)', () => {
	it.each<{ name: string; profile: VendorProfileId; config: SessionConfig }>([
		{
			name: 'a required sandbox -> profile-cannot-carry',
			profile: 'claude-code',
			config: configOf({ sandbox: 'required' }),
		},
		{
			name: 'an MCP server -> profile-cannot-carry',
			profile: 'claude-code',
			config: configOf({ mcpServers: [{ name: 'probe', command: 'node', args: [], env: {} }] }),
		},
		{
			name: 'the generic profile -> profile-cannot-carry',
			profile: 'acp-generic',
			config: configOf(),
		},
	])('$name', ({ profile, config }) => {
		expect(
			printWordsOf({ profile, resolved: SONNET, config, readFolders: LOT_FOLDERS }),
		).toMatchObject({ refusal: 'profile-cannot-carry' })
	})
})

/** The plan of the fixture with `resolved` as its open request's tier. */
function planOf(params: {
	resolved: ResolvedTier
	plan?: Partial<Omit<StationPlan, 'open'>>
}): StationPlan {
	const plan = stationPlanFixtureOf(params.plan)
	return { ...plan, open: { ...plan.open, resolved: params.resolved } }
}

const TIER_WORDS = ['--executor', 'command', '--tier', 'standard', '--model', 'sonnet']
const VENDOR_WORDS = ['--vendor', 'anthropic', '--agent', AGENT_TEXT]

describe('printStartWordsOf: a plan -> the start words of a print run, with no session (F-1c)', () => {
	it.each<{ name: string; plan: StationPlan; words: string[] }>([
		{
			name: 'step 1 with an effort and a vendor -> --effort after --model and the print agent text',
			plan: planOf({ resolved: SONNET_HIGH }),
			words: ['--step', '1', '--attempt', '1', ...TIER_WORDS, '--effort', 'high', ...VENDOR_WORDS],
		},
		{
			name: 'round 2, no attempt, no effort -> no --attempt and no --effort',
			plan: planOf({
				resolved: SONNET,
				plan: { station: 'fixer', step: null, round: 2, attempt: null },
			}),
			words: ['--round', '2', ...TIER_WORDS, ...VENDOR_WORDS],
		},
	])('$name', ({ plan, words }) => {
		expect(printStartWordsOf({ plan, agentId: 'claude-print' })).toEqual(words)
	})
})

function resultLineOf(fields: Record<string, unknown>): string {
	return JSON.stringify({ type: 'result', ...fields })
}

const GOOD_FIELDS = {
	subtype: 'success',
	is_error: false,
	result: 'done',
	session_id: 'print-session',
	total_cost_usd: 0.25,
	usage: {
		input_tokens: 10,
		output_tokens: 20,
		cache_read_input_tokens: 30,
		cache_creation_input_tokens: 40,
	},
	modelUsage: { 'claude-sonnet-5-5': {} },
}

const GOOD_READING = {
	via: 'print',
	sessionId: 'print-session',
	servedModels: ['claude-sonnet-5-5'],
	tokens: { input: 10, output: 20, cacheRead: 30, cacheWrite: 40 },
	cost: { amount: 0.25, currency: 'USD' },
	resultText: 'done',
	subtype: 'success',
	durationMs: 1_200,
}

/** A run with no result line: whether it says it is an error is not pinned. */
const NOTHING_READ = {
	via: 'print',
	servedModels: [],
	tokens: {},
	durationMs: 1_200,
	isError: expect.any(Boolean),
}

describe('printObservationOf: the output of a print run -> what its result line says (F-2)', () => {
	it.each<{
		name: string
		lines: string[]
		exitCode: number
		reading: Record<string, unknown>
	}>([
		{
			name: 'a result line among stderr lines -> the four parts, models, money, session and text',
			lines: ['warming up', resultLineOf(GOOD_FIELDS), 'bye'],
			exitCode: 0,
			reading: { ...GOOD_READING, isError: false },
		},
		{
			name: 'two result lines -> the last one is read',
			lines: [resultLineOf({ ...GOOD_FIELDS, result: 'first' }), resultLineOf(GOOD_FIELDS)],
			exitCode: 0,
			reading: { ...GOOD_READING, isError: false },
		},
		{
			name: 'no result line -> nothing read, the exit and duration kept',
			lines: ['{"type":"system"}', 'done'],
			exitCode: 0,
			reading: NOTHING_READ,
		},
		{
			name: 'is_error true -> the error, what the line holds kept',
			lines: [resultLineOf({ ...GOOD_FIELDS, is_error: true })],
			exitCode: 1,
			reading: { ...GOOD_READING, isError: true },
		},
		{ name: 'no output -> nothing read', lines: [], exitCode: 2, reading: NOTHING_READ },
	])('$name', ({ lines, exitCode, reading }) => {
		const read = printObservationOf({ output: lines.join('\n'), exitCode, durationMs: 1_200 })
		const { exit, ...rest } = read

		expect({ ...rest, code: exit.code }).toEqual({ ...reading, code: exitCode })
	})
})

function printObservation(params: Partial<PrintObservation>): PrintObservation {
	return {
		via: 'print',
		servedModels: [],
		tokens: {},
		isError: false,
		exit: { code: 0, signal: null, stderrTail: '' },
		durationMs: 1_000,
		...params,
	}
}

describe('stationEndWordsOf: a print run -> the end words from its result line (F-7)', () => {
	it.each<{ name: string; result: StationRunResult; words: string[] }>([
		{
			name: 'a result that ended well -> exit 0, the model, four parts, money and duration, no --agent',
			result: stationRunResultOf({
				via: 'print',
				partial: true,
				observation: printObservation({
					sessionId: 'print-session',
					servedModels: ['claude-sonnet-5-5'],
					tokens: { input: 10, output: 20, cacheRead: 30, cacheWrite: 40 },
					cost: { amount: 0.25, currency: 'USD' },
					durationMs: 12_345,
				}),
			}),
			words: [
				'--run',
				'run-1',
				'--exit',
				'0',
				'--model',
				'claude-sonnet-5-5',
				'--tokens-in',
				'10',
				'--tokens-out',
				'20',
				'--tokens-cache-read',
				'30',
				'--tokens-cache-write',
				'40',
				'--money',
				'0.250000',
				'USD',
				'--duration',
				'12.345',
			],
		},
		{
			name: 'print-failed with no usage -> exit 15, verdict failed, the absent facts left out',
			result: stationRunResultOf({
				via: 'print',
				partial: true,
				outcome: { kind: 'print-failed', detail: 'no result line' },
				exit: 15,
				observation: printObservation({ isError: true }),
			}),
			words: ['--run', 'run-1', '--exit', '15', '--verdict', 'failed', '--duration', '1.000'],
		},
		{
			name: 'only two token parts reported -> only those two',
			result: stationRunResultOf({
				via: 'print',
				partial: true,
				observation: printObservation({ tokens: { input: 5, output: 6 } }),
			}),
			words: [
				'--run',
				'run-1',
				'--exit',
				'0',
				'--tokens-in',
				'5',
				'--tokens-out',
				'6',
				'--duration',
				'1.000',
			],
		},
	])('$name', ({ result, words }) => {
		const plan = stationPlanFixtureOf()

		expect(
			stationEndWordsOf({ plan, run: 'run-1', result, vocabulary: vocabularyFixtureOf() }),
		).toEqual(words)
	})
})
