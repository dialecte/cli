import { liveSessionsOf } from '../factory/runner/relay/live-sessions.ts'
import { connectRelay } from '../factory/runner/relay/relay-client.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { jsonOf, printLines, textOf } from '../lib/print/print.ts'
import { subjectOf } from './runner-render.ts'
import { RUNNER_LINES } from './runner.constants.ts'

import type { RunnerList } from '../factory/json-schema/generated/runner.schema.generated.ts'
import type { LiveSession } from '../factory/runner/relay/live-sessions.types.ts'
import type { RunnerDeps } from '../factory/runner/station/station-run.types.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { RunnerCall } from './runner.types.ts'

/** A live session as `list` shows it: the line and the `--json` entry, from its relay's hello or why none came. */
async function entryOf(params: {
	session: LiveSession
	deps: RunnerDeps
}): Promise<{ line: string; entry: RunnerList['sessions'][number] }> {
	const { session, deps } = params
	const { sessionId, agentId, pid } = session
	const values = { session: sessionId, agent: agentId, pid: String(pid) }
	const client = await connectRelay({
		session,
		stateHome: deps.stateHome,
		...(deps.uid !== undefined && { uid: deps.uid }),
	})
	if ('refusal' in client) {
		return {
			line: fillMessage({
				template: RUNNER_LINES.listUnreachable,
				values: { ...values, why: client.line },
			}),
			entry: { sessionId, agentId, pid, unreachable: client.line },
		}
	}
	client.close()
	const { lot, station, step, round, run } = client.hello
	return {
		line: fillMessage({
			template: RUNNER_LINES.listLive,
			values: { ...values, subject: subjectOf(client.hello), run },
		}),
		entry: { sessionId, agentId, pid, lot, station, step, round, run },
	}
}

/** `runner list`: every live session, and on standard error the locks no runner reads; exit 0. */
export async function listVerb(params: RunnerCall): Promise<CommandResult> {
	const { json, deps } = params
	const { sessions, unreadable } = liveSessionsOf({ stateHome: deps.stateHome })
	if (unreadable.length > 0) {
		printLines({
			stream: 'stderr',
			lines: unreadable.map((line) =>
				fillMessage({ template: RUNNER_LINES.listUnreadable, values: { line } }),
			),
		})
	}
	const entries = await Promise.all(sessions.map((session) => entryOf({ session, deps })))
	if (json) {
		const object: RunnerList = {
			schema: 1,
			kind: 'list',
			sessions: entries.map(({ entry }) => entry),
		}
		return { exitCode: 0, output: jsonOf(object, 2) }
	}
	const lines = entries.map(({ line }) => line)
	return { exitCode: 0, output: textOf(lines.length === 0 ? [RUNNER_LINES.listNone] : lines) }
}
