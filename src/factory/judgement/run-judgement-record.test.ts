import { atelierRefsOf, git, temporaryRepository } from '../records/__tests__/record-repository.ts'
import { readStream } from '../records/read-stream.ts'
/** What one judgement run on the fake agent keeps of itself: when each record is written and what it holds. */
import { agentAliveOf, eventually, promptTextsOf } from '../runner/__tests__/chat-kit.ts'
import { requestsOf } from '../runner/__tests__/lifecycle-kit.ts'
import { FIRST_USAGE } from '../runner/__tests__/usage-kit.ts'
import { JSON_RPC_RATE_LIMITED } from '../runner/runner.constants.ts'
import { claimOf } from './__tests__/judgement-kit.ts'
import {
	answerTextOf,
	judgementRunOf,
	messageTurnOf,
	NO_SUCH_MODEL,
	NOT_INSTALLED,
	SILENT_TURN,
	silentRunOf,
} from './__tests__/judgement-run-kit.ts'
import { keepJudgementRun } from './judgement-run-record.ts'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { FactoryRecord } from '../records/records.types.ts'
import type { RunCase } from './__tests__/judgement-run-kit.ts'
import type { KeepRunParams } from './judgement-run-record.types.ts'
import type { JudgementDeps } from './judgement.types.ts'

/** What was done, in order: each record kept, each prompt, the session closed, the agent stopped. */
const done = vi.hoisted(() => [] as string[])

vi.mock('../runner/start-agent.ts', async function watched(importOriginal) {
	const original = await importOriginal<typeof import('../runner/start-agent.ts')>()
	return {
		...original,
		startAgent: async function startWatched(...args: Parameters<typeof original.startAgent>) {
			const connection = await original.startAgent(...args)
			if ('refusal' in connection) return connection
			const { openSession, stop } = connection
			connection.stop = function watchedStop() {
				done.push('agent stopped')
				return stop()
			}
			connection.openSession = async function watchedOpen(open) {
				const session = await openSession(open)
				if ('refusal' in session) return session
				const { prompt, close } = session
				// a copy: the connection's own stop closes the session it kept, which must not count as a close here
				return {
					...session,
					prompt: function watchedPrompt(each: Parameters<typeof prompt>[0]) {
						done.push('prompt sent')
						return prompt(each)
					},
					close: function watchedClose() {
						done.push('session closed')
						return close()
					},
				}
			}
			return connection
		},
	}
})

beforeEach(function forgetDone() {
	done.length = 0
})

const SOUND = claimOf({ at: 'src/ended.ts:2' })
const SOUND_TURN = messageTurnOf({ text: answerTextOf([SOUND]) })
const NO_JSON_TURN = messageTurnOf({ text: 'All of it holds.' })
const ANSWERED = {
	state: 'answered',
	claims: [{ ...SOUND, settled: 'holds' }],
}

const ONE_TURN_TOKENS = {
	input: 10,
	output: 20,
	cacheRead: 30,
	cacheWrite: 40,
	total: 100,
}
const ANSWERED_END = {
	state: 'answered',
	servedModels: ['model-s'],
	tokens: ONE_TURN_TOKENS,
	exactness: 'exact',
}
const STOPPED_END = {
	state: 'failed',
	outcome: 'stopped',
	servedModels: [],
	tokens: {},
	exactness: 'atLeast',
}
const STORE_FAILED = ['the record store failed']

type Judged = ReturnType<typeof judgementRunOf>

/** The body of the start of a run of this case. */
function startBodyOf(params: {
	judged: Pick<Judged, 'bytes' | 'subject' | 'tree'>
	kindHash: string
}) {
	const { subject, tree } = params.judged
	return {
		judgement: 'design-facts',
		kindHash: params.kindHash,
		side: 'lot',
		inputs: [
			{ what: 'file', hash: subject.hash },
			{ what: 'head', hash: tree.head },
		],
		askedTier: 'standard',
		setModel: 'sonnet',
	}
}

/** The end of each kept call, `undefined` for a start. */
function endsOf(params: { kept: readonly KeepRunParams[] }) {
	return params.kept.map(({ body }) => body.end)
}

/** A hook a case fires itself, as the signal would. */
function hookedRunOf(params: RunCase & { turns: NonNullable<RunCase['turns']> }) {
	const held: { hook: () => void; isInterrupted: boolean } = {
		hook: () => undefined,
		isInterrupted: false,
	}
	const { deps: change, ...rest } = params
	const judged = judgementRunOf({
		...rest,
		deps: (base) => ({
			onInterrupt: (registered) => {
				held.hook = registered
				return () => undefined
			},
			interrupted: () => held.isInterrupted,
			...change?.(base),
		}),
	})
	function fire(): void {
		held.isInterrupted = true
		held.hook()
	}
	/**
	 * Resolves once the agent has the prompt, or once a run that never sends it has ended: no bound of its own. The
	 * run is wrapped so that it is not awaited here.
	 */
	async function running() {
		let isOver = false
		function over(): void {
			isOver = true
		}
		const started = judged.run().catch(String)
		void started.then(over, over)
		await eventually({
			check: () => isOver || promptTextsOf(judged.fake).length > 0,
			milliseconds: Number.POSITIVE_INFINITY,
		})
		return { started }
	}
	return { ...judged, fire, running }
}

/** The real writer in a repository of its own, as the deps of a run. */
function storedIn(params: { root: string }): (base: JudgementDeps) => Partial<JudgementDeps> {
	const { root } = params
	return () => ({
		treeOf: () => ({ root, head: 'a'.repeat(40), changed: false }),
		keepRun: (params) => keepJudgementRun(params),
	})
}

/** The records of the one stream of runs a repository holds, as stored. */
function runRecordsOf(params: { root: string }): FactoryRecord[] {
	const { root } = params
	const [ref = ''] = atelierRefsOf(root).split(' ')
	const stream = ref.replace('refs/atelier-local/', '')
	const read = readStream({ root, stream, visibility: 'local' })
	return read.ok ? read.records.map(({ value }) => value as FactoryRecord) : []
}

describe('runJudgement: a run whose session opened -> kept once before its first prompt and once with its end', () => {
	it('a sound answer -> the start with no end before the prompt, then the whole run naming the start', async () => {
		const held: KeepRunParams[] = []
		const judged = judgementRunOf({
			turns: () => [SOUND_TURN],
			deps: () => ({
				keepRun: (params) => {
					done.push(params.body.end === undefined ? 'start kept' : 'end kept')
					held.push(params)
					return { id: `kept-${held.length}`, month: '2026-12' }
				},
			}),
		})

		const report = await judged.run()

		expect(report).toMatchObject({ end: ANSWERED })
		expect(report).not.toHaveProperty('notRecorded')
		const { kind } = report as { kind: { hash: string } }
		const start = startBodyOf({ judged, kindHash: kind.hash })
		expect(held).toEqual([
			{ root: judged.tree.root, body: start },
			{
				root: judged.tree.root,
				body: { ...start, end: ANSWERED_END },
				start: { id: 'kept-1', month: '2026-12' },
			},
		])
		expect(done).toEqual([
			'start kept',
			'prompt sent',
			'end kept',
			'session closed',
			'agent stopped',
		])
		expect(judged.started).toHaveLength(1)
		expect(judged.started[0]).not.toHaveProperty('notRecorded')
	})

	it('an answer of a wrong form twice -> kept as invalid-answer, no outcome, the tokens of both prompts', async () => {
		const judged = judgementRunOf({
			turns: () => [NO_JSON_TURN, messageTurnOf({ text: 'None.', usage: FIRST_USAGE })],
		})

		await judged.run()

		expect(endsOf({ kept: judged.kept })).toEqual([
			undefined,
			{
				state: 'invalid-answer',
				servedModels: ['model-s'],
				tokens: {
					input: 20,
					output: 40,
					cacheRead: 60,
					cacheWrite: 80,
					total: 200,
				},
				exactness: 'exact',
			},
		])
	})

	it('a silent agent -> kept as failed with the outcome’s one word', async () => {
		const { run, kept } = silentRunOf({ turns: [SILENT_TURN] })

		await run()

		expect(endsOf({ kept })).toEqual([
			undefined,
			{
				state: 'failed',
				outcome: 'stalled',
				servedModels: [],
				tokens: {},
				exactness: 'atLeast',
			},
		])
	})
})

describe('runJudgement: refused before the session opens -> nothing kept', () => {
	it.each<RunCase & { name: string; refusal: string }>([
		{
			name: 'an agent that is not installed',
			...NOT_INSTALLED,
			refusal: 'agent-not-installed',
		},
		{
			name: 'a session that does not open',
			script: NO_SUCH_MODEL,
			refusal: 'session-not-opened',
		},
		{
			name: 'interrupted as it opens',
			deps: () => ({ interrupted: () => true }),
			refusal: 'interrupted-before-start',
		},
		{
			name: 'the interrupt hook fired before the session opens',
			deps: () => ({
				onInterrupt: (hook) => {
					hook()
					return () => undefined
				},
			}),
			refusal: 'interrupted-before-start',
		},
	])('$name', async ({ refusal, ...given }) => {
		const { run, kept } = judgementRunOf({
			...given,
			turns: () => [SOUND_TURN],
		})

		await expect(run()).resolves.toMatchObject({ refusal })
		expect(kept).toEqual([])
	})
})

describe('runJudgement: a record -> none of the run’s own texts in its bytes', () => {
	it('a failed run with a message, its session, agent pin, repository path and judged file', async () => {
		const root = temporaryRepository()
		const message = 'words the agent wrote about itself'
		const judged = judgementRunOf({
			turns: () => [{ steps: [], end: { kind: 'error', code: -32603, message } }],
			deps: storedIn({ root }),
		})

		const report = await judged.run()

		expect(report).toMatchObject({
			end: { state: 'failed', outcome: { kind: 'agent-error' } },
		})
		const { observation } = report as {
			observation: { sessionId: string; agentPin: string }
		}
		expect(JSON.stringify(report)).toContain(message)
		expect(atelierRefsOf(root)).toMatch(/^refs\/atelier-local\/runs\//)
		const ref = atelierRefsOf(root).split(' ')[0] ?? ''
		const bytes = git(root, ['log', '--patch', '--format=%B', ref])
		expect(bytes).toContain('"outcome":"agent-error"')
		const texts = [message, observation.sessionId, observation.agentPin, root, judged.subject.name]
		expect(texts.filter((text) => bytes.includes(text))).toEqual([])
	})
})

describe('judgementEndingOf: an interrupt -> the end is kept before the hook returns, and never a second time', () => {
	it('the hook mid-turn, the run not awaited -> the end is in the repository’s store: stopped, at least', async () => {
		const root = temporaryRepository()
		const judged = hookedRunOf({
			turns: () => [SILENT_TURN],
			deps: storedIn({ root }),
		})
		const { started } = await judged.running()

		judged.fire()
		const records = runRecordsOf({ root })
		await started

		expect(records.map(({ supersedes }) => supersedes)).toEqual([[], [records[0]?.id]])
		expect(records[1]?.body).toMatchObject({ end: STOPPED_END })
		expect(runRecordsOf({ root })).toEqual(records)
	})

	it.each<{ name: string; hooks: number }>([
		{
			name: 'the hook, then the run settling by itself -> one end, that of the hook',
			hooks: 1,
		},
		{ name: 'the hook twice -> one end', hooks: 2 },
	])('$name', async ({ hooks }) => {
		const judged = hookedRunOf({ turns: () => [SILENT_TURN] })
		const { started } = await judged.running()

		for (let turn = 0; turn < hooks; turn += 1) judged.fire()
		const atHook = endsOf({ kept: judged.kept })
		await started

		expect(atHook).toEqual([undefined, STOPPED_END])
		expect(endsOf({ kept: judged.kept })).toEqual(atHook)
	})

	it('the hook after a sound end -> one end, the sound one', async () => {
		const judged = hookedRunOf({ turns: () => [SOUND_TURN] })

		await judged.run()
		judged.fire()

		expect(endsOf({ kept: judged.kept })).toEqual([undefined, ANSWERED_END])
	})

	it('under the hook -> the end kept before the agent’s stop begins', async () => {
		const judged = hookedRunOf({
			turns: () => [SILENT_TURN],
			deps: () => ({
				keepRun: (params) => {
					done.push(params.body.end === undefined ? 'start kept' : 'end kept')
					return { id: 'kept', month: '2026-12' }
				},
			}),
		})
		const { started } = await judged.running()

		judged.fire()
		const atHook = [...done]
		await started

		expect(atHook).toEqual(['start kept', 'prompt sent', 'end kept', 'agent stopped'])
		await expect(eventually({ check: () => !agentAliveOf(judged.fake) })).resolves.toBe(true)
	})
})

describe('runJudgement: a keep that fails or throws -> the answer as it was, with the reasons', () => {
	/** A writer that keeps a list and fails the calls `isFailing` names. */
	function failingOf(params: {
		isFailing(call: KeepRunParams): boolean
		fail(): { faults: readonly string[] }
	}) {
		const calls: KeepRunParams[] = []
		function keepRun(call: KeepRunParams) {
			calls.push(call)
			return params.isFailing(call) ? params.fail() : { id: 'kept', month: '2026-12' }
		}
		return { calls, keepRun }
	}
	function isStart({ body }: KeepRunParams) {
		return body.end === undefined
	}
	function isEnd({ body }: KeepRunParams) {
		return body.end !== undefined
	}
	function faulted() {
		return { faults: ['ref: git update-ref: refused'] }
	}
	function thrown(): never {
		throw new Error('words of the thrown error')
	}

	it('the start cannot be kept -> its reasons with the started call, the run goes on, its end kept alone', async () => {
		const { calls, keepRun } = failingOf({ isFailing: isStart, fail: faulted })
		const judged = judgementRunOf({
			turns: () => [SOUND_TURN],
			deps: () => ({ keepRun }),
		})

		const report = await judged.run()

		expect(report).toMatchObject({ end: ANSWERED })
		expect(report).not.toHaveProperty('notRecorded')
		expect(judged.started).toEqual([
			expect.objectContaining({
				notRecorded: ['ref: git update-ref: refused'],
			}),
		])
		expect(endsOf({ kept: calls })).toEqual([undefined, ANSWERED_END])
		expect(calls[1]).not.toHaveProperty('start')
	})

	it('the end cannot be kept -> the answer as it was, the reasons in the report', async () => {
		const { keepRun } = failingOf({ isFailing: isEnd, fail: faulted })
		const judged = judgementRunOf({
			turns: () => [SOUND_TURN],
			deps: () => ({ keepRun }),
		})

		await expect(judged.run()).resolves.toMatchObject({
			end: ANSWERED,
			notRecorded: ['ref: git update-ref: refused'],
		})
		expect(judged.started[0]).not.toHaveProperty('notRecorded')
	})

	it('a keep that throws at the start -> one reason in fixed words with the started call', async () => {
		const { keepRun } = failingOf({ isFailing: isStart, fail: thrown })
		const judged = judgementRunOf({
			turns: () => [SOUND_TURN],
			deps: () => ({ keepRun }),
		})

		await expect(judged.run()).resolves.toMatchObject({ end: ANSWERED })
		expect(judged.started).toEqual([expect.objectContaining({ notRecorded: STORE_FAILED })])
	})

	it('a keep that throws at the end -> one reason in fixed words in the report', async () => {
		const { keepRun } = failingOf({ isFailing: isEnd, fail: thrown })
		const judged = judgementRunOf({
			turns: () => [SOUND_TURN],
			deps: () => ({ keepRun }),
		})

		await expect(judged.run()).resolves.toMatchObject({
			end: ANSWERED,
			notRecorded: STORE_FAILED,
		})
	})

	it('a keep that throws in the hook -> the hook returns, one reason in fixed words', async () => {
		const { calls, keepRun } = failingOf({ isFailing: isEnd, fail: thrown })
		const judged = hookedRunOf({
			turns: () => [SILENT_TURN],
			deps: () => ({ keepRun }),
		})
		const { started } = await judged.running()

		expect(judged.fire).not.toThrow()

		await expect(started).resolves.toMatchObject({
			end: { state: 'failed', outcome: { kind: 'stopped', by: 'interrupt' } },
			notRecorded: STORE_FAILED,
		})
		expect(endsOf({ kept: calls })).toEqual([undefined, STOPPED_END])
	})

	it('a rate limit with an end that cannot be kept -> the failed end as it was', async () => {
		const { keepRun } = failingOf({ isFailing: isEnd, fail: faulted })
		const judged = judgementRunOf({
			turns: () => [
				{
					steps: [],
					end: { kind: 'error', code: JSON_RPC_RATE_LIMITED, message: 'no' },
				},
			],
			deps: () => ({ keepRun }),
		})

		await expect(judged.run()).resolves.toMatchObject({
			end: { state: 'failed', outcome: { kind: 'rate-limited' } },
			notRecorded: ['ref: git update-ref: refused'],
		})
		expect(requestsOf({ fake: judged.fake, method: 'session/prompt' })).toHaveLength(1)
	})
})
