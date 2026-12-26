import { isRecord } from '../factory/is-record.ts'
import { outcomeTextOf } from '../factory/runner/station/outcome-text.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { textOf } from '../lib/print/print.ts'
import { printSafeJsonOf, refusedOf, subjectOf } from './runner-render.ts'
import { lostOf, sessionClientOf } from './runner-session.ts'
import { RUNNER_LINES, RUNNER_UPDATE_TEXT_LIMIT } from './runner.constants.ts'

import type { RelayClient, RelayFrameOut } from '../factory/runner/relay/relay.types.ts'
import type { RunnerEvent } from '../factory/runner/runner.types.ts'
import type { RunnerDeps } from '../factory/runner/station/station-run.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { RunnerCall } from './runner.types.ts'

/** The first characters of the text an update carries, or none. */
function updateTextOf(params: { event: Extract<RunnerEvent, { kind: 'update' }> }): string {
	const { content } = params.event.update
	if (!isRecord(content) || typeof content.text !== 'string') return ''
	return fillMessage({
		template: RUNNER_LINES.updateText,
		values: { text: content.text.slice(0, RUNNER_UPDATE_TEXT_LIMIT) },
	})
}

/** The title of a request, or the empty text when it names none. */
function titleOf(params: { event: Extract<RunnerEvent, { kind: 'permission-asked' }> }): string {
	const { title } = params.event.request.toolCall
	return typeof title === 'string' ? title : ''
}

/** The line of an exit: its code, else its signal, else neither. */
function exitLineOf(params: { event: Extract<RunnerEvent, { kind: 'exit' }> }): string {
	const { exit } = params.event
	const code = exit.code ?? exit.signal
	if (code === null) return RUNNER_LINES.exitAlone
	return fillMessage({ template: RUNNER_LINES.exit, values: { code: String(code) } })
}

/** The line of one event. */
function eventLineOf(params: { event: RunnerEvent }): string {
	const { event } = params
	switch (event.kind) {
		case 'update':
			return fillMessage({
				template: RUNNER_LINES.update,
				values: { update: event.update.sessionUpdate, text: updateTextOf({ event }) },
			})
		case 'permission-asked':
			return fillMessage({
				template: RUNNER_LINES.asked,
				values: { request: event.requestId, title: titleOf({ event }) },
			})
		case 'permission-answered':
			return fillMessage({
				template: RUNNER_LINES.answered,
				values: { request: event.requestId, decision: event.decision, by: event.by },
			})
		case 'prompt-started':
			return fillMessage({
				template: RUNNER_LINES.promptStarted,
				values: { id: event.promptId, from: event.from },
			})
		case 'prompt-ended':
			return fillMessage({
				template: RUNNER_LINES.promptEnded,
				values: { id: event.promptId, reason: outcomeTextOf({ outcome: event.outcome }) },
			})
		case 'notice':
			return fillMessage({ template: RUNNER_LINES.notice, values: { method: event.method } })
		case 'exit':
			return exitLineOf({ event })
		case 'unsupported-request':
			return fillMessage({
				template: RUNNER_LINES.unsupportedRequest,
				values: { method: event.method },
			})
		case 'reader-dropped':
			return fillMessage({
				template: RUNNER_LINES.readerDropped,
				values: { reason: event.reason },
			})
	}
}

/** The line of one frame after the hello; undefined for the frames a watcher is not told. */
function frameLineOf(params: { frame: RelayFrameOut; sessionId: string }): string | undefined {
	const { frame, sessionId } = params
	if (frame.type === 'event') return eventLineOf({ event: frame.event })
	if (frame.type !== 'ended') return undefined
	return fillMessage({
		template: RUNNER_LINES.sessionEnded,
		values: {
			session: sessionId,
			reason: outcomeTextOf({ outcome: frame.outcome }),
			exit: String(frame.exit),
		},
	})
}

/** Says a frame as it came: a `--json` object a line, or its watch line with the agent's text escaped. */
function sayFrame(params: {
	frame: RelayFrameOut
	sessionId: string
	json: boolean
	deps: RunnerDeps
}): void {
	const { frame, sessionId, json, deps } = params
	if (json) {
		for (const line of printSafeJsonOf({ value: { schema: 1, kind: 'frame', ...frame } }))
			deps.out(line)
		return
	}
	const line = frameLineOf({ frame, sessionId })
	if (line !== undefined) deps.out(deps.vocabulary.escape(line))
}

/** The hello, said: the attached line and the count of events cut, or its `--json` frame. */
function sayHello(params: { client: RelayClient; json: boolean; deps: RunnerDeps }): void {
	const { client, json, deps } = params
	const { hello } = client
	if (json) {
		for (const line of printSafeJsonOf({ value: { kind: 'frame', ...hello } })) deps.out(line)
		return
	}
	deps.out(
		fillMessage({
			template: RUNNER_LINES.attached,
			values: { session: hello.sessionId, subject: subjectOf(hello), run: hello.run },
		}),
	)
	if (hello.historyCut === 0) return
	deps.out(fillMessage({ template: RUNNER_LINES.cut, values: { count: String(hello.historyCut) } }))
}

/** Says every frame, history then live, until the ended frame (true) or the close without one (false). */
function watched(params: {
	client: RelayClient
	json: boolean
	deps: RunnerDeps
}): Promise<boolean> {
	const { client, json, deps } = params
	const { sessionId } = client.hello
	return new Promise((resolve) => {
		function onFrame(frame: RelayFrameOut): void {
			sayFrame({ frame, sessionId, json, deps })
			if (frame.type === 'ended') resolve(true)
		}
		for (const frame of client.frames()) onFrame(frame)
		client.subscribe({ listener: onFrame })
		void client.closed.then(() => resolve(false))
	})
}

/** `runner attach <session>`: the live session's history and events as they come, until its end; exit 0. */
export async function attachVerb(params: RunnerCall): Promise<CommandResult> {
	const { words, json, deps } = params
	const [sessionId = ''] = words
	const client = await sessionClientOf({ sessionId, deps })
	if ('refusal' in client) return refusedOf({ refusal: client, json })
	sayHello({ client, json, deps })
	const ended = await watched({ client, json, deps })
	client.close()
	return ended
		? { exitCode: 0, output: textOf([]) }
		: lostOf({ sessionId, what: RUNNER_LINES.beforeEnd, json })
}
