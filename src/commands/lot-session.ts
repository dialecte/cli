/**
 * `dialecte lot session <id> start [--host <agent>] [--json]`: records the start of a driving session in the lot's
 * events (CB1 section 5.1).
 */
import { isDeepStrictEqual } from 'node:util'

import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { detectAgentHosts } from '../lib/models/detect-agent-hosts.ts'
import { VENDOR_HOSTS } from '../lib/models/model-tiers.constants.ts'
import { JSON_FLAG } from '../lib/parse-invocation.constants.ts'
import { jsonOf, textOf } from '../lib/print/print.ts'
import { readArguments } from '../lib/review-rounds/round-arguments.ts'
import { SESSION_BUDGET } from '../lib/session/lot-session.constants.ts'
import { lotUsageExit, lotRefusalExit } from '../lib/store/lot-exits.ts'
import { runningEndCommandOf } from '../lib/store/lot-next.ts'
import { isTerminalState } from '../lib/store/lot-state.ts'
import { NEXT_COMMANDS } from '../lib/store/store.constants.ts'
import { SESSION_NEXT_LINE } from './lot-session-target.constants.ts'
import { sessionTargetOf, writeSessionEvent } from './lot-session-target.ts'
import {
	LOT_SESSION_FLAGS,
	LOT_SESSION_LINES,
	LOT_SESSION_REFUSALS,
	LOT_SESSION_SUB_VERB,
	LOT_SESSION_USAGE_REASONS,
	LOT_SESSION_VALUE_OPTIONS,
	LOT_SESSION_VERB,
	SESSION_STARTED_KIND,
} from './lot-session.constants.ts'
import { lotStatusOfInput } from './lot-status.ts'

import type { CommandResult } from '../lib/command-result.types.ts'
import type { SessionTarget, SessionVerbParams } from './lot-session-target.types.ts'
import type { LotSessionStartJson } from './lot-session.types.ts'

/** `lot session <id> start`: writes one `lot.session-started` event; nothing when the same session is already started. */
export function lotSession(params: SessionVerbParams): CommandResult {
	const read = readArguments({
		argv: params.argv,
		valueOptions: LOT_SESSION_VALUE_OPTIONS,
		flags: LOT_SESSION_FLAGS,
	})
	const json = params.argv.includes(JSON_FLAG)
	if (typeof read === 'string') return lotUsageExit({ reason: read, json })
	const [id, subVerb, ...extra] = read.words
	if (id === undefined || subVerb !== LOT_SESSION_SUB_VERB || extra.length > 0)
		return lotUsageExit({ reason: LOT_SESSION_USAGE_REASONS.takes, json })
	const target = sessionTargetOf({ id, cwd: params.cwd, json })
	if ('exitCode' in target) return target
	const host = read.values.get('host')
	const refusals = refusalsOf({ target, host })
	if (refusals.length > 0) return lotRefusalExit({ lines: refusals, json })
	const hosts =
		host === undefined ? [...detectAgentHosts({ env: params.env ?? process.env })] : [host]
	const same = sameStartOf({ target, hosts })
	if (same !== undefined) return answerOf({ target, session: same, written: false, json })
	const written = writeSessionEvent({
		target,
		kind: SESSION_STARTED_KIND,
		fields: { hosts },
		verb: LOT_SESSION_VERB,
		json,
		now: params.now,
	})
	if ('exitCode' in written) return written
	return answerOf({ target, session: { at: written.at, hosts }, written: true, json })
}

/** Every refusal at once: a closed lot, a host the table does not know, a station of the lot running. */
function refusalsOf(params: { target: SessionTarget; host: string | undefined }): string[] {
	const { target, host } = params
	const { name, state, session } = target
	const closed = isTerminalState(state)
		? [fillMessage({ template: LOT_SESSION_REFUSALS.closed, values: { name, state } })]
		: []
	const agents = VENDOR_HOSTS.map((vendor) => vendor.agent)
	const unknownHost =
		host === undefined || agents.includes(host)
			? []
			: [
					fillMessage({
						template: LOT_SESSION_REFUSALS.host,
						values: { host, agents: agents.join(LOT_SESSION_LINES.hostSeparator) },
					}),
				]
	const { running } = session
	const open =
		closed.length > 0 || running === null
			? []
			: [
					fillMessage({
						template: LOT_SESSION_REFUSALS.open,
						values: {
							station: running.station,
							name,
							run: running.run,
							at: running.at,
							worktree: target.input.identity.worktree ?? target.input.identity.repository,
							command: runningEndCommandOf({ name, station: running.station, run: running.run }),
						},
					}),
				]
	return [...closed, ...unknownHost, ...open]
}

/** The start already recorded when no event follows it and it names the same hosts; undefined otherwise. */
function sameStartOf(params: {
	target: SessionTarget
	hosts: readonly string[]
}): { at: string; hosts: readonly string[] } | undefined {
	const { target, hosts } = params
	const { started } = target.session
	const last = target.events.at(-1)
	if (started === null || last?.kind !== SESSION_STARTED_KIND) return undefined
	return isDeepStrictEqual(started.hosts, hosts) ? started : undefined
}

/** The answer: the started line (or the already line) and the status next, or the JSON of them. */
function answerOf(params: {
	target: SessionTarget
	session: { at: string; hosts: readonly string[] }
	written: boolean
	json: boolean
}): CommandResult {
	const { target, session, written, json } = params
	const status = lotStatusOfInput({
		input: target.input,
		keep: target.keep,
		lotFolder: target.lotFolder,
		entries: target.entries,
	})
	// a lot that takes a start is open: its status names a next; the prime is the way back when it does not
	const next =
		status.next ?? fillMessage({ template: NEXT_COMMANDS.prime, values: { name: target.name } })
	if (json) {
		const answer: LotSessionStartJson = { lot: target.name, session, written, next }
		return { exitCode: 0, output: jsonOf(answer, 2) }
	}
	if (!written)
		return {
			exitCode: 0,
			output: textOf([
				fillMessage({ template: LOT_SESSION_LINES.already, values: { at: session.at } }),
			]),
		}
	return {
		exitCode: 0,
		output: textOf([
			fillMessage({
				template: LOT_SESSION_LINES.started,
				values: {
					name: target.name,
					at: session.at,
					hosts:
						session.hosts.join(LOT_SESSION_LINES.hostSeparator) || LOT_SESSION_LINES.hostUnknown,
					steps: String(SESSION_BUDGET.steps),
					rounds: String(SESSION_BUDGET.rounds),
				},
			}),
			fillMessage({ template: SESSION_NEXT_LINE, values: { command: next } }),
		]),
	}
}
