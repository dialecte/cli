/** What the chat seam cases share (design SO4-A cases C-1 to C-12, D-1 to D-4): scripted turns, an opened session, event and log readers. */
import { isProcessAlive } from '../../../lib/process-alive.ts'
import { LIFECYCLE_SCRIPT, openOf } from './lifecycle-kit.ts'

import type {
	AgentConnection,
	OpenSession,
	PinnedAgent,
	RunnerEvent,
	RunnerSession,
} from '../runner.types.ts'
import type { FakeAcpScript, FakeTurn, FakeTurnEnd, FakeTurnStep } from './fake-acp-script.types.ts'
import type { FakeAgent } from './fake-agent-row.ts'
import type { lifecycleKitOf } from './lifecycle-kit.ts'

export const END_TURN: FakeTurnEnd = { kind: 'result', stopReason: 'end_turn' }

/** One scripted turn. */
export function turnOf(params: { steps?: readonly FakeTurnStep[]; end?: FakeTurnEnd }): FakeTurn {
	return { steps: params.steps ?? [], end: params.end ?? END_TURN }
}

/** The whole lifecycle script with these turns, one per `session/prompt`. */
export function scriptOf(params: {
	turns: readonly FakeTurn[]
	session?: Partial<FakeAcpScript['session']>
}): FakeAcpScript {
	return {
		...LIFECYCLE_SCRIPT,
		session: { ...LIFECYCLE_SCRIPT.session, ...params.session },
		turns: params.turns,
	}
}

export type OpenedChat = { fake: FakeAgent; connection: AgentConnection; session: RunnerSession }

/** Starts a fake from the script and opens a session on it (`open` changes the request). */
export async function openedOf(params: {
	kit: ReturnType<typeof lifecycleKitOf>
	script: FakeAcpScript
	open?: OpenSession
	profile?: PinnedAgent['profile']
}): Promise<OpenedChat> {
	const fake = params.kit.fakeOf({
		script: params.script,
		...(params.profile === undefined ? {} : { profile: params.profile }),
	})
	const connection = await params.kit.start({ fake })
	const session = await connection.openSession(params.open ?? openOf())
	if ('refusal' in session) throw new Error(`session not opened: ${session.line}`)
	return { fake, connection, session }
}

/** Resolves true once `check` holds, false after `milliseconds`: a wait that fails by assertion, never by timeout. */
export async function eventually(params: {
	check: () => boolean
	milliseconds?: number
}): Promise<boolean> {
	const deadline = Date.now() + (params.milliseconds ?? 4_000)
	while (Date.now() < deadline) {
		if (params.check()) return true
		await new Promise<void>(function tick(resolve) {
			setTimeout(resolve, 20)
		})
	}
	return params.check()
}

/** The text of each `session/prompt` the fake received, in order. */
export function promptTextsOf(fake: FakeAgent): readonly string[] {
	return fake
		.received()
		.filter((message) => message.method === 'session/prompt')
		.map(function textOf(message) {
			const { prompt } = message.params as { prompt: { text: string }[] }
			return prompt.map((part) => part.text).join('')
		})
}

/** The prompts the fake received and the turns it ended, in the order they happened: `prompt:<text>`, `ended:<turn>`. */
export function turnSequenceOf(fake: FakeAgent): readonly string[] {
	return fake.log().flatMap(function entryOf(entry) {
		if (entry.kind === 'turn-ended') return [`ended:${entry.turn}`]
		if (entry.kind === 'received' && entry.message.method === 'session/prompt') {
			const { prompt } = entry.message.params as { prompt: { text: string }[] }
			return [`prompt:${prompt.map((part) => part.text).join('')}`]
		}
		return []
	})
}

/** The methods the fake received after the first `session/prompt`, in order. */
export function methodsAfterFirstPrompt(fake: FakeAgent): readonly unknown[] {
	const methods = fake.received().map((message) => message.method)
	return methods.slice(methods.indexOf('session/prompt') + 1)
}

/** The answers the fake received to its `session/request_permission` requests, in order. */
export function permissionAnswersOf(fake: FakeAgent): readonly unknown[] {
	return fake
		.received()
		.filter((message) => message.method === undefined && message.id !== undefined)
		.map((message) => (message.result as { outcome?: unknown } | undefined)?.outcome)
}

/** One short line per event, in order: its kind and the one fact a case pins. */
export function summaryOf(event: RunnerEvent): string {
	if (event.kind === 'update') return `update:${event.update.sessionUpdate}`
	if (event.kind === 'notice') return `notice:${event.method}`
	if (event.kind === 'prompt-started') return `prompt-started:${event.from}`
	if (event.kind === 'prompt-ended') return `prompt-ended:${event.outcome.kind}`
	if (event.kind === 'permission-answered')
		return `permission-answered:${event.decision}:${event.by}`
	if (event.kind === 'unsupported-request') return `unsupported-request:${event.method}`
	return event.kind
}

/** The text of each agent message chunk among the events, in order. */
export function chunkTextsOf(events: readonly RunnerEvent[]): readonly string[] {
	return events.flatMap(function textOf(event) {
		if (event.kind !== 'update' || event.update.sessionUpdate !== 'agent_message_chunk') return []
		return [(event.update.content as { text: string }).text]
	})
}

/** Whether the process the fake logged at its start still runs. */
export function agentAliveOf(fake: FakeAgent): boolean {
	const pid = fake.pid()
	return pid !== undefined && isProcessAlive(pid)
}

/** The promise's value, or 'timeout' after the wait: a hang fails by assertion, never by test timeout. */
export async function valueWithin<Value>(params: {
	promise: Promise<Value>
	milliseconds: number
}): Promise<Value | 'timeout'> {
	let timer: NodeJS.Timeout | undefined
	const timeout = new Promise<'timeout'>((resolve) => {
		timer = setTimeout(() => resolve('timeout'), params.milliseconds)
	})
	try {
		return await Promise.race([params.promise, timeout])
	} finally {
		clearTimeout(timer)
	}
}
