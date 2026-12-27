/**
 * A scripted ACP agent over stdio (design SO4-A section 13). Run as `node fake-acp-agent.ts`; `FAKE_ACP_SCRIPT` names
 * the script (`FakeAcpScript`), `FAKE_ACP_LOG` the file it logs its start and every received message to, one JSON line each.
 */
import { spawn } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { text } from 'node:stream/consumers'

import { lineReaderOf } from '../line-reader.ts'
import { CLAUDE_META_KEY } from '../profiles/claude-code-profile.constants.ts'

import type {
	FakeAcpScript,
	FakeLogEntry,
	FakeModelScript,
	FakePrintScript,
	FakeTurnStep,
} from './fake-acp-script.types.ts'

type Message = Record<string, unknown>

const LOG = process.env.FAKE_ACP_LOG ?? ''

// the print form is one command, not a session: it plays its own script and exits before any of the rest
if (process.argv.includes('-p')) await playPrint()

const SCRIPT = JSON.parse(readFileSync(process.env.FAKE_ACP_SCRIPT ?? '', 'utf8')) as FakeAcpScript
const METHOD_NOT_FOUND = -32601
const AUTH_REQUIRED = -32000

let model = SCRIPT.session.model
const effortOf: Record<string, string> = Object.fromEntries(
	SCRIPT.session.models.flatMap(function effortEntry(entry) {
		return entry.effort ? [[entry.value, entry.effort.current]] : []
	}),
)
let mode = SCRIPT.session.mode
let turnIndex = 0
/** Whether the turn in flight ignores `session/cancel`. */
let ignoringCancel = false
let cancelled = false
let wakeCancel: (() => void) | undefined
let nextOutgoing = 1000
const waiting = new Map<number, (result: Message) => void>()

function log(entry: FakeLogEntry): void {
	appendFileSync(LOG, `${JSON.stringify(entry)}\n`)
}

/** Writes `lines` to a stream, resolved once they are flushed. */
function written(params: { stream: NodeJS.WriteStream; lines: readonly string[] }): Promise<void> {
	const { stream, lines } = params
	const chunk = lines.map((line) => `${line}\n`).join('')
	return new Promise<void>(function flushed(resolve) {
		stream.write(chunk, () => resolve())
	})
}

/** The print form (`-p`): logs its words and its input, waits, prints the script's lines and exits. */
async function playPrint(): Promise<never> {
	const script = JSON.parse(
		readFileSync(process.env.FAKE_PRINT_SCRIPT ?? '', 'utf8'),
	) as FakePrintScript
	const stdin = await text(process.stdin)
	log({
		kind: 'print',
		cwd: process.cwd(),
		argv: process.argv.slice(2),
		stdin,
		runnerAgent: process.env.DIALECTE_RUNNER_AGENT,
	})
	await new Promise<void>((resolve) => setTimeout(resolve, script.delayMs ?? 0))
	await written({ stream: process.stderr, lines: script.stderrLines ?? [] })
	await written({ stream: process.stdout, lines: script.stdoutLines })
	process.exit(script.exitCode ?? 0)
}

function send(message: Message): void {
	process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...message })}\n`)
}

function answer(params: { id: unknown; result: unknown }): void {
	send({ id: params.id, result: params.result })
}

function fail(params: { id: unknown; code: number; message: string; data?: unknown }): void {
	send({ id: params.id, error: { code: params.code, message: params.message, data: params.data } })
}

function effortId(): string {
	return SCRIPT.session.effortConfigId ?? 'effort'
}

function modeId(): string {
	return SCRIPT.session.modeConfigId ?? 'mode'
}

function modelOf(value: string): FakeModelScript | undefined {
	return SCRIPT.session.models.find(function isIt(entry) {
		return entry.value === value
	})
}

/** The `configOptions` the session advertises now; the effort option only for a model scripted with one. */
function configOptions(): readonly unknown[] {
	const effort = modelOf(model)?.effort
	function select(params: {
		id: string
		category: string
		current: string
		values: readonly string[]
	}) {
		return {
			id: params.id,
			name: params.id,
			category: params.category,
			type: 'select',
			currentValue: params.current,
			options: params.values.map(function optionOf(value) {
				return { value, name: value }
			}),
		}
	}
	return [
		select({
			id: 'model',
			category: 'model',
			current: model,
			values: SCRIPT.session.models.map(function valueOf(entry) {
				return entry.value
			}),
		}),
		...(effort
			? [
					select({
						id: effortId(),
						category: 'thought_level',
						current: effortOf[model] ?? effort.current,
						values: effort.values,
					}),
				]
			: []),
		...(SCRIPT.session.omitModeOption
			? []
			: [select({ id: modeId(), category: 'mode', current: mode, values: SCRIPT.session.modes })]),
	]
}

function sessionResult(): Message {
	return {
		...(SCRIPT.session.omitSessionId ? {} : { sessionId: SCRIPT.session.sessionId }),
		...(SCRIPT.session.omitConfigOptions ? {} : { configOptions: configOptions() }),
		modes: {
			currentModeId: mode,
			availableModes: SCRIPT.session.modes.map(function modeOf(id) {
				return { id, name: id }
			}),
		},
	}
}

function updateAbout(params: { sessionId: string; update: Message }): void {
	send({ method: 'session/update', params })
}

function update(params: Message): void {
	updateAbout({ sessionId: SCRIPT.session.sessionId, update: params })
}

function hasSandbox(message: Message): boolean {
	const meta = (message.params as Message | undefined)?._meta as Message | undefined
	const options = (meta?.[CLAUDE_META_KEY] as Message | undefined)?.options as Message | undefined
	return options?.sandbox !== undefined
}

function onSessionMethod(message: Message): void {
	const { id, method } = message as { id: unknown; method: string }
	if (method === 'session/new' && SCRIPT.session.exitOnNew) process.exit(1)
	if (method === 'session/new' && SCRIPT.session.authRequiredOnNew !== undefined)
		return fail({ id, code: AUTH_REQUIRED, message: SCRIPT.session.authRequiredOnNew })
	if (
		method === 'session/new' &&
		SCRIPT.session.failNewWhenSandbox !== undefined &&
		hasSandbox(message)
	)
		return fail({ id, code: -32603, message: SCRIPT.session.failNewWhenSandbox })
	if (method === 'session/resume' && SCRIPT.session.resetModelOnResume) model = SCRIPT.session.model
	answer({ id, result: sessionResult() })
	if (method === 'session/load') SCRIPT.session.replayOnLoad?.forEach(update)
}

function onSetOption(message: Message): void {
	const { id, params } = message as { id: unknown; params: { configId: string; value: string } }
	if (SCRIPT.session.setOptionError !== undefined)
		return fail({ id, code: -32603, message: SCRIPT.session.setOptionError })
	const ignored = SCRIPT.session.ignoredOptions?.includes(params.configId) === true
	if (!ignored && params.configId === 'model') model = params.value
	if (!ignored && params.configId === effortId()) effortOf[model] = params.value
	if (!ignored && params.configId === modeId()) mode = params.value
	answer({ id, result: { configOptions: configOptions() } })
}

function request(params: { method: string; params: unknown }): Promise<Message> {
	const id = nextOutgoing++
	send({ id, method: params.method, params: params.params })
	return new Promise(function waitFor(resolve) {
		waiting.set(id, resolve)
	})
}

function spawnChild(step: Extract<FakeTurnStep, { kind: 'spawn-child' }>): void {
	const hold =
		step.lifetimeMs === undefined
			? 'setInterval(()=>{},1000)'
			: `setTimeout(()=>process.exit(0),${step.lifetimeMs})`
	const body = step.ignoreTerm ? `process.on('SIGTERM',()=>{});${hold}` : hold
	const child = spawn(process.execPath, ['-e', body], {
		detached: step.detached,
		stdio: step.inheritStdio ? 'inherit' : 'ignore',
	})
	child.unref()
	log({ kind: 'child', pid: child.pid ?? 0 })
}

async function runStep(step: FakeTurnStep): Promise<void> {
	if (step.kind === 'chunk')
		update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: step.text } })
	if (step.kind === 'usage')
		update({ sessionUpdate: 'usage_update', used: step.used, size: step.size, cost: step.cost })
	if (step.kind === 'notification') send({ method: step.method, params: step.params })
	if (step.kind === 'mode-update')
		updateAbout({
			sessionId: step.sessionId ?? SCRIPT.session.sessionId,
			update: { sessionUpdate: 'current_mode_update', currentModeId: step.modeId },
		})
	if (step.kind === 'config-mode-update') {
		const own = step.sessionId === undefined
		const before = mode
		mode = step.value
		const options = configOptions()
		if (!own) mode = before
		updateAbout({
			sessionId: step.sessionId ?? SCRIPT.session.sessionId,
			update: { sessionUpdate: 'config_option_update', configOptions: options },
		})
	}
	if (step.kind === 'permission')
		await request({
			method: 'session/request_permission',
			params: {
				sessionId: SCRIPT.session.sessionId,
				toolCall: { toolCallId: 'call-a', ...step.toolCall },
				options: step.options,
			},
		})
	if (step.kind === 'fs-read')
		await request({
			method: 'fs/read_text_file',
			params: { sessionId: SCRIPT.session.sessionId, path: step.path },
		})
	if (step.kind === 'raw-line') process.stdout.write(`${step.line}\n`)
	if (step.kind === 'spawn-child') spawnChild(step)
	if (step.kind === 'stderr') process.stderr.write(`${step.text}\n`)
	if (step.kind === 'write-file') {
		mkdirSync(dirname(step.path), { recursive: true })
		writeFileSync(step.path, step.text)
	}
	if (step.kind === 'pause')
		await new Promise<void>(function waitOut(resolve) {
			setTimeout(resolve, step.milliseconds)
		})
	if (step.kind === 'wait-for-file') await fileSeenOf(step.path)
	if (step.kind === 'wait-for-cancel' && !cancelled)
		await new Promise<void>(function waitFor(resolve) {
			wakeCancel = resolve
		})
}

async function onPrompt(message: Message): Promise<void> {
	const id = message.id
	const turnNumber = turnIndex
	const turn = SCRIPT.turns[turnIndex++]
	cancelled = false
	ignoringCancel = turn?.ignoreCancel === true
	if (turn === undefined) return fail({ id, code: METHOD_NOT_FOUND, message: 'no scripted turn' })
	for (const step of turn.steps) {
		if (cancelled) break
		await runStep(step)
	}
	const { end } = turn
	if (end.kind !== 'exit') log({ kind: 'turn-ended', turn: turnNumber })
	if (end.kind === 'exit') process.exit(end.code)
	if (end.kind === 'cancelled' || cancelled)
		return answer({ id, result: { stopReason: 'cancelled' } })
	if (end.kind === 'error')
		return fail({ id, code: end.code, message: end.message, data: end.data })
	const modelUsage = end.servesSetModel ? [{ model, token_count: 1 }] : end.modelUsage
	answer({
		id,
		result: {
			stopReason: end.stopReason,
			usage: end.usage,
			_meta: modelUsage ? { quota: { model_usage: modelUsage } } : undefined,
		},
	})
}

function onMessage(message: Message): void {
	log({ kind: 'received', message })
	const { id, method } = message as { id: unknown; method?: string }
	if (method === undefined) {
		const resolve = waiting.get(id as number)
		waiting.delete(id as number)
		resolve?.(message)
		return
	}
	if (method === 'initialize' && SCRIPT.initialize.exitInstead !== undefined) {
		const { steps, code } = SCRIPT.initialize.exitInstead
		void (async function exitAfter() {
			for (const step of steps) await runStep(step)
			process.exit(code)
		})()
		return
	}
	if (method === 'initialize') {
		const { protocolVersion, agentInfo, agentCapabilities, authMethods } = SCRIPT.initialize
		return answer({
			id,
			result: { protocolVersion, agentInfo, agentCapabilities, authMethods: authMethods ?? [] },
		})
	}
	if (method === 'session/new' || method === 'session/resume' || method === 'session/load')
		return onSessionMethod(message)
	if (method === 'session/set_config_option') return onSetOption(message)
	if (method === 'session/prompt') void onPrompt(message)
	else if (method === 'session/cancel' && !ignoringCancel) {
		cancelled = true
		wakeCancel?.()
	} else if (method === 'session/close' && SCRIPT.answerClose) {
		answerCloseOf(() => answer({ id, result: {} }))
	} else if (id !== undefined) fail({ id, code: METHOD_NOT_FOUND, message: `no method ${method}` })
}

log({
	kind: 'start',
	pid: process.pid,
	env: Object.fromEntries(
		SCRIPT.loggedEnvKeys.map(function entryOf(key) {
			return [key, process.env[key]]
		}),
	),
})
/** Resolves once the file exists. */
function fileSeenOf(path: string): Promise<void> {
	return new Promise<void>(function watch(resolve) {
		const poll = setInterval(function look() {
			if (!existsSync(path)) return
			clearInterval(poll)
			resolve()
		}, 20)
	})
}

/** Answers `session/close` at once, after `closeAfterMs`, or once the `closeGate` file exists. */
function answerCloseOf(send: () => void): void {
	const { closeGate, closeAfterMs } = SCRIPT
	if (closeGate !== undefined) void fileSeenOf(closeGate).then(send)
	else if (closeAfterMs === undefined) send()
	else setTimeout(send, closeAfterMs)
}

lineReaderOf({
	input: process.stdin,
	onLine(line) {
		onMessage(JSON.parse(line) as Message)
	},
	onEnd() {
		process.exit(0)
	},
})
