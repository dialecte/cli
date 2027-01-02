/** The record of one judgement run: its body from what was observed, and how its two writes stand in a stream. */
import { join } from 'node:path'

import {
	atelierRefsOf,
	commitByHand,
	git,
	idOf,
	temporaryFolder,
	temporaryRepository,
} from '../records/__tests__/record-repository.ts'
import { PRIVATE_REPOSITORIES, QUIET_CHECKS } from '../records/__tests__/test-kinds.constants.ts'
import { composeRecord } from '../records/compose-record.ts'
import { RECORD_KINDS } from '../records/kinds/record-kinds.constants.ts'
import { readStream } from '../records/read-stream.ts'
import {
	FILE_HASH,
	HEAD,
	HOLDING,
	KIND_HASH,
	OBSERVATION,
	reportOf,
} from './__tests__/judgement-kit.ts'
import { judgementRunBodyOf, keepJudgementRun } from './judgement-run-record.ts'

import { describe, expect, it } from 'vitest'

import type { RunObservation } from '../runner/runner.types.ts'
import type { StationRunOutcome } from '../runner/station/station-run.types.ts'
import type { JudgementRunBody, KeepRunResult, KeptRun } from './judgement-run-record.types.ts'
import type { JudgementEnd } from './judgement.types.ts'

const DECEMBER_REF = 'refs/atelier-local/runs/2026-12'

const STARTED_BODY: JudgementRunBody = {
	judgement: 'design-facts',
	kindHash: KIND_HASH,
	side: 'lot',
	inputs: [
		{ what: 'file', hash: FILE_HASH },
		{ what: 'head', hash: HEAD },
	],
	askedTier: 'standard',
}

const ENDED_BODY: JudgementRunBody = {
	...STARTED_BODY,
	end: {
		state: 'answered',
		servedModels: ['model-s'],
		tokens: {
			input: 100,
			output: 200,
			cacheRead: 300,
			cacheWrite: 400,
			total: 1000,
		},
		exactness: 'exact',
	},
}

const ANSWERED_END: JudgementEnd = { state: 'answered', claims: HOLDING }

/** A run of `design-facts` with this observation, ended as answered unless told otherwise: what a body is made of. */
function runOf(
	params: { observation?: Partial<RunObservation>; end?: JudgementEnd; changed?: boolean } = {},
) {
	const { observation, end = ANSWERED_END, changed = false } = params
	const { kind, subject, tree } = reportOf()
	return {
		kind,
		subject,
		tree: { ...tree, changed },
		observation: { ...OBSERVATION, ...observation },
		end,
	}
}

describe('judgementRunBodyOf: the run as counts, hashes, names and fixed words', () => {
	it('no end -> the kind, the inputs and the asked tier alone', () => {
		const { kind, subject, tree } = reportOf()

		expect(judgementRunBodyOf({ kind, subject, tree, observation: OBSERVATION })).toEqual(
			STARTED_BODY,
		)
	})

	it('a tree with local changes -> the head marked changed', () => {
		expect(judgementRunBodyOf(runOf({ changed: true }))).toEqual({
			...ENDED_BODY,
			inputs: [
				{ what: 'file', hash: FILE_HASH },
				{ what: 'head', hash: HEAD, changed: true },
			],
		})
	})
})

describe('judgementRunBodyOf: an observation with a part missing -> the part absent, the count at least', () => {
	const ALL = {
		input: 100,
		output: 200,
		cacheRead: 300,
		cacheWrite: 400,
		total: 1000,
	}
	const NO_OUTPUT = {
		input: 100,
		cacheRead: 300,
		cacheWrite: 400,
		total: 1000,
	}

	it.each<{
		name: string
		tokens: RunObservation['tokens']
		partial: boolean
		exactness: 'exact' | 'atLeast'
	}>([
		{
			name: 'all five parts reported',
			tokens: ALL,
			partial: false,
			exactness: 'exact',
		},
		{
			name: 'one part missing in one turn, its known sum',
			tokens: { ...ALL, output: 20 },
			partial: true,
			exactness: 'atLeast',
		},
		{
			name: 'a part no turn reported',
			tokens: NO_OUTPUT,
			partial: true,
			exactness: 'atLeast',
		},
		{
			name: 'no usage at all',
			tokens: {},
			partial: true,
			exactness: 'atLeast',
		},
		{
			name: 'a reported zero',
			tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
			partial: false,
			exactness: 'exact',
		},
	])('$name', ({ tokens, partial, exactness }) => {
		expect(judgementRunBodyOf(runOf({ observation: { tokens, partial } })).end).toStrictEqual({
			state: 'answered',
			servedModels: ['model-s'],
			tokens,
			exactness,
		})
	})
})

describe('judgementRunBodyOf: a model name of another form -> the fixed word in its place, the tokens kept', () => {
	it.each<{ name: string; model: string; recorded: string }>([
		{
			name: 'a name with a suffix in brackets',
			model: 'claude-opus-5-6[1m]',
			recorded: 'claude-opus-5-6[1m]',
		},
		{
			name: 'a name with a dot before a digit',
			model: 'gpt-4.1-mini',
			recorded: 'gpt-4.1-mini',
		},
		{ name: 'one word', model: 'sonnet', recorded: 'sonnet' },
		{
			name: '100 characters',
			model: 'a'.repeat(100),
			recorded: 'a'.repeat(100),
		},
		{ name: 'a path', model: '/work/models/one', recorded: 'withheld' },
		{
			name: 'a web address',
			model: 'https://example.invalid/model',
			recorded: 'withheld',
		},
		{
			name: 'a mail address',
			model: 'someone@example.invalid',
			recorded: 'withheld',
		},
		{
			name: 'a host name',
			model: 'models.example.invalid',
			recorded: 'withheld',
		},
		{ name: 'an IP address', model: '10.0.0.1', recorded: 'withheld' },
		{
			name: 'a resource name with colons',
			model: 'arn:region:model:1',
			recorded: 'withheld',
		},
		{ name: 'a text with a blank', model: 'two words', recorded: 'withheld' },
		{ name: '101 characters', model: 'a'.repeat(101), recorded: 'withheld' },
	])('$name, as a served and as the set model', ({ model, recorded }) => {
		expect(
			judgementRunBodyOf(runOf({ observation: { servedModels: [model], setModel: model } })),
		).toEqual({
			...ENDED_BODY,
			setModel: recorded,
			end: { ...ENDED_BODY.end, servedModels: [recorded] },
		})
	})

	it('two names of another form -> the word once, a sound name beside it kept', () => {
		const servedModels = ['/one', 'sonnet', 'two words']

		expect(judgementRunBodyOf(runOf({ observation: { servedModels } }))).toEqual({
			...ENDED_BODY,
			end: { ...ENDED_BODY.end, servedModels: ['withheld', 'sonnet'] },
		})
	})

	it('no served model told -> an empty list', () => {
		expect(judgementRunBodyOf(runOf({ observation: { servedModels: [] } })).end).toEqual({
			...ENDED_BODY.end,
			servedModels: [],
		})
	})
})

/** One outcome of each kind: the type check refuses a list that lacks one. */
const EVERY_OUTCOME: {
	[Kind in StationRunOutcome['kind']]: StationRunOutcome
} = {
	ended: { kind: 'ended', stopReason: 'max_tokens' },
	cancelled: { kind: 'cancelled' },
	budget: { kind: 'budget', stoppedBy: 'runner', limit: 'maxTotalTokens' },
	'rate-limited': { kind: 'rate-limited' },
	'sign-in-needed': { kind: 'sign-in-needed' },
	'agent-error': { kind: 'agent-error', code: 1, message: 'a message' },
	'mode-escaped': { kind: 'mode-escaped', mode: 'a mode' },
	exited: { kind: 'exited', exit: { code: 1, signal: null, stderrTail: '' } },
	'protocol-error': { kind: 'protocol-error', detail: 'a detail' },
	stalled: { kind: 'stalled', silentMs: 1 },
	stopped: { kind: 'stopped', by: 'interrupt' },
	'no-verdict': { kind: 'no-verdict' },
	'outside-verdict': { kind: 'outside-verdict' },
	'unasked-call': { kind: 'unasked-call', callKind: 'execute' },
	'relay-failed': { kind: 'relay-failed', detail: 'a detail' },
	'print-failed': { kind: 'print-failed', detail: 'a detail' },
}

/** The record of a body as the store composes it. */
function composedOf(params: { body: JudgementRunBody }) {
	return composeRecord({
		draft: {
			stamp: { id: idOf(1), writtenAt: '2026-12-26T12:00:00.000Z' },
			kind: 'judgement-run',
			subject: { kind: 'runs', id: '2026-12' },
			author: { actor: 'role:runner', via: null },
			parents: [],
			supersedes: [],
			body: params.body,
		},
		registry: RECORD_KINDS,
		checks: QUIET_CHECKS,
		repositories: PRIVATE_REPOSITORIES,
	})
}

describe('judgementRunBodyOf: every kind of outcome -> a body the schema accepts, the kind alone', () => {
	it.each(Object.values(EVERY_OUTCOME))('$kind', (outcome) => {
		const run = runOf({ end: { state: 'failed', outcome } })

		expect(judgementRunBodyOf(run)).toEqual({
			...ENDED_BODY,
			end: { ...ENDED_BODY.end, state: 'failed', outcome: outcome.kind },
		})
		expect(composedOf({ body: judgementRunBodyOf(run) })).toMatchObject({ ok: true })
	})
})

/** The records of December's stream in a repository, as stored; the fault of a read as it is. */
function decemberOf(params: { root: string }) {
	const { root } = params
	const read = readStream({
		root,
		stream: 'runs/2026-12',
		visibility: 'local',
	})
	return read.ok ? read.records.map(({ value }) => value) : read.faults
}

/** The whole record of a kept run. */
function recordOf(params: {
	kept: KeptRun
	at: string
	body: JudgementRunBody
	supersedes?: readonly string[]
}) {
	const { kept, at, body, supersedes = [] } = params
	return {
		envelope: 1,
		id: kept.id,
		kind: 'judgement-run',
		kindVersion: 1,
		subject: { kind: 'runs', id: kept.month },
		author: { actor: 'role:runner', via: null },
		writtenAt: at,
		parents: [],
		supersedes,
		visibility: 'local',
		body,
	}
}

describe('keepJudgementRun: an end -> replaces its start in the month the run started in', () => {
	it.each([
		{
			name: 'a start and its end -> the end naming the start it replaces',
			startedAt: '2026-12-15T10:00:00.000Z',
			endedAt: '2026-12-15T10:05:00.000Z',
		},
		{
			name: 'a start in the last minute of December, an end in January -> both in December',
			startedAt: '2026-12-31T23:59:30.000Z',
			endedAt: '2027-01-01T00:02:00.000Z',
		},
	])('$name', ({ startedAt, endedAt }) => {
		const root = temporaryRepository()

		const answers: KeepRunResult[] = []

		expect(() => {
			answers.push(keepJudgementRun({ root, body: STARTED_BODY, now: new Date(startedAt) }))
			const start = answers[0] as KeptRun
			answers.push(keepJudgementRun({ root, body: ENDED_BODY, start, now: new Date(endedAt) }))
		}).not.toThrow()
		const [start, end] = answers as [KeptRun, KeptRun]

		expect([start.month, end.month]).toEqual(['2026-12', '2026-12'])
		expect(atelierRefsOf(root)).toMatch(new RegExp(`^${DECEMBER_REF} [0-9a-f]+\n$`))
		expect(decemberOf({ root })).toEqual([
			recordOf({ kept: start, at: startedAt, body: STARTED_BODY }),
			recordOf({
				kept: end,
				at: endedAt,
				body: ENDED_BODY,
				supersedes: [start.id],
			}),
		])
	})

	it('two runs kept from two linked worktrees -> both in the one stream', () => {
		const root = temporaryRepository()
		const other = join(temporaryFolder(), 'linked')
		git(root, ['worktree', 'add', '--quiet', '-b', 'other', other])
		const now = new Date('2026-12-15T10:00:00.000Z')

		const answers: KeepRunResult[] = []

		expect(() => {
			answers.push(keepJudgementRun({ root, body: STARTED_BODY, now }))
			answers.push(keepJudgementRun({ root: other, body: STARTED_BODY, now }))
		}).not.toThrow()
		const [first, second] = answers as [KeptRun, KeptRun]

		const at = now.toISOString()
		expect(decemberOf({ root })).toEqual([
			recordOf({ kept: first, at, body: STARTED_BODY }),
			recordOf({ kept: second, at, body: STARTED_BODY }),
		])
	})

	it('a damaged stream -> the fault that names its file, nothing thrown, nothing added', () => {
		const root = temporaryRepository()
		const path = `records/judgement-run/01MA/${idOf(1)}.json`
		const head = commitByHand({
			root,
			ref: DECEMBER_REF,
			files: { [path]: 'not json' },
		})

		expect(
			keepJudgementRun({
				root,
				body: STARTED_BODY,
				now: new Date('2026-12-15T10:00:00.000Z'),
			}),
		).toEqual({ faults: [`${path}: damaged: not JSON`] })
		expect(atelierRefsOf(root)).toBe(`${DECEMBER_REF} ${head}\n`)
	})
})
