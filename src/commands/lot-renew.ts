/**
 * `dialecte lot renew <id> [--reason <text>] [--force] [--json]`: records that the driving session is due to be
 * renewed, after a check that the lot is at a clean break (CB1 section 5.2).
 */
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { JSON_FLAG } from '../lib/parse-invocation.constants.ts'
import { jsonOf, textOf } from '../lib/print/print.ts'
import { readArguments } from '../lib/review-rounds/round-arguments.ts'
import { handedOverOf } from '../lib/session/handed-over.ts'
import { lotUsageExit, lotRefusalExit } from '../lib/store/lot-exits.ts'
import { runningEndCommandOf } from '../lib/store/lot-next.ts'
import { isTerminalState } from '../lib/store/lot-state.ts'
import { NEXT_COMMANDS } from '../lib/store/store.constants.ts'
import {
	LOT_RENEW_FLAGS,
	LOT_RENEW_LINES,
	LOT_RENEW_REFUSALS,
	LOT_RENEW_USAGE_REASONS,
	LOT_RENEW_VALUE_OPTIONS,
	LOT_RENEW_VERB,
	RENEW_BUDGET_REASON,
	RENEW_DUE_KIND,
	RENEW_REASON_LIMIT,
} from './lot-renew.constants.ts'
import { SESSION_NEXT_LINE } from './lot-session-target.constants.ts'
import { sessionTargetOf, writeSessionEvent } from './lot-session-target.ts'

import type { CommandResult } from '../lib/command-result.types.ts'
import type { HandedOver } from '../lib/session/handed-over.types.ts'
import type { LotRenewJson, RenewRequest } from './lot-renew.types.ts'
import type { SessionTarget, SessionVerbParams } from './lot-session-target.types.ts'

/** `lot renew <id>`: writes one `lot.renew-due` event; nothing when the session already holds one. */
export function lotRenew(params: SessionVerbParams): CommandResult {
	const request = requestOf({ argv: params.argv })
	if ('exitCode' in request) return request
	const { id, reason, force, json } = request
	const target = sessionTargetOf({ id, cwd: params.cwd, json })
	if ('exitCode' in target) return target
	const { name, state, session } = target
	if (isTerminalState(state))
		return lotRefusalExit({
			lines: [fillMessage({ template: LOT_RENEW_REFUSALS.closed, values: { name, state } })],
			json,
		})
	const next = fillMessage({ template: NEXT_COMMANDS.prime, values: { name } })
	if (session.renew !== null)
		return answerOf({
			target,
			renew: {
				...session.renew,
				steps: session.steps,
				rounds: session.rounds,
				running: session.running?.run ?? null,
			},
			written: false,
			next,
			json,
		})
	const handed = handedOf({ target })
	const refusals = refusalsOf({ target, reason, handed })
	if (refusals.hard.length > 0 || (refusals.forceable.length > 0 && !force))
		return lotRefusalExit({
			lines: [...refusals.hard, ...(force ? [] : refusals.forceable)],
			json,
		})
	const renew = {
		reason: reason ?? RENEW_BUDGET_REASON,
		due: session.due,
		steps: session.steps,
		rounds: session.rounds,
		forced: refusals.forceable.length > 0,
		partial: handed !== null && ('unreadable' in handed || handed.partial),
		running: session.running?.run ?? null,
	}
	const written = writeSessionEvent({
		target,
		kind: RENEW_DUE_KIND,
		fields: renew,
		verb: LOT_RENEW_VERB,
		json,
		now: params.now,
	})
	if ('exitCode' in written) return written
	return answerOf({ target, renew: { ...renew, at: written.at }, written: true, next, json })
}

/** The words of a call read: the lot, the reason, the flags; the usage exit when they do not read. */
function requestOf(params: { argv: string[] }): RenewRequest | CommandResult {
	const read = readArguments({
		argv: params.argv,
		valueOptions: LOT_RENEW_VALUE_OPTIONS,
		flags: LOT_RENEW_FLAGS,
	})
	const json = params.argv.includes(JSON_FLAG)
	if (typeof read === 'string') return lotUsageExit({ reason: read, json })
	const [id, ...extra] = read.words
	if (id === undefined) return lotUsageExit({ reason: LOT_RENEW_USAGE_REASONS.noId, json })
	if (extra.length > 0)
		return lotUsageExit({
			reason: fillMessage({
				template: LOT_RENEW_USAGE_REASONS.extra,
				values: { extra: extra.join(' ') },
			}),
			json,
		})
	return { id, reason: read.values.get('reason'), force: read.flags.has('force'), json }
}

/** The state the lot's last station or check handed over against its worktree; null for a lot with no worktree. */
function handedOf(params: { target: SessionTarget }): HandedOver | null {
	const { worktree } = params.target.input.identity
	return worktree === null ? null : handedOverOf({ timeline: params.target.timeline, worktree })
}

/** The refusals at once: those no flag overrides, and those `--force` does (a running station, a partial worktree). */
function refusalsOf(params: {
	target: SessionTarget
	reason: string | undefined
	handed: HandedOver | null
}): { hard: string[]; forceable: string[] } {
	const { target, reason, handed } = params
	const { name, session } = target
	const budget = { steps: String(session.budget.steps), rounds: String(session.budget.rounds) }
	const below =
		reason === undefined && session.due === null
			? [
					fillMessage({
						template: LOT_RENEW_REFUSALS.below,
						values: {
							steps: String(session.steps),
							rounds: String(session.rounds),
							stepBudget: budget.steps,
							roundBudget: budget.rounds,
						},
					}),
				]
			: []
	const badReason =
		reason !== undefined &&
		(reason === '' || reason.length > RENEW_REASON_LIMIT || /[\r\n]/.test(reason))
			? [LOT_RENEW_REFUSALS.reason]
			: []
	const { running } = session
	const open =
		running === null
			? []
			: [
					fillMessage({
						template: LOT_RENEW_REFUSALS.open,
						values: {
							station: running.station,
							name,
							run: running.run,
							at: running.at,
							command: runningEndCommandOf({ name, station: running.station, run: running.run }),
						},
					}),
				]
	return {
		hard: [...below, ...badReason],
		forceable: [...open, ...worktreeRefusalOf({ handed })],
	}
}

/** The refusal a partial or unreadable worktree gives; none when the state is as handed over (or no worktree). */
function worktreeRefusalOf(params: { handed: HandedOver | null }): string[] {
	const { handed } = params
	if (handed === null) return []
	if ('unreadable' in handed)
		return [
			fillMessage({ template: LOT_RENEW_REFUSALS.unreadable, values: { why: handed.unreadable } }),
		]
	if (!handed.partial) return []
	const { last, recorded, current } = handed
	if (last === null || recorded === null)
		return [
			fillMessage({
				template: LOT_RENEW_REFUSALS.unrecorded,
				values: { uncommitted: String(handed.uncommitted) },
			}),
		]
	return [
		fillMessage({
			template: LOT_RENEW_REFUSALS.changed,
			values: {
				by: last.station ?? LOT_RENEW_LINES.check,
				at: last.at,
				recorded: recorded.slice(0, LOT_RENEW_LINES.hashLength),
				current: current.slice(0, LOT_RENEW_LINES.hashLength),
			},
		}),
	]
}

/** The answer: the renew line (or the already line) with the prime to run next, or the JSON of them. */
function answerOf(params: {
	target: SessionTarget
	renew: LotRenewJson['renew']
	written: boolean
	next: string
	json: boolean
}): CommandResult {
	const { target, renew, written, next } = params
	if (params.json) {
		const answer: LotRenewJson = { lot: target.name, renew, written, next }
		return { exitCode: 0, output: jsonOf(answer, 2) }
	}
	if (!written)
		return {
			exitCode: 0,
			output: textOf([
				fillMessage({
					template: LOT_RENEW_LINES.already,
					values: { at: renew.at, reason: renew.reason },
				}),
			]),
		}
	return {
		exitCode: 0,
		output: textOf([
			fillMessage({
				template: LOT_RENEW_LINES.renewed,
				values: {
					name: target.name,
					reason: renew.reason,
					steps: String(renew.steps),
					rounds: String(renew.rounds),
				},
			}),
			fillMessage({ template: SESSION_NEXT_LINE, values: { command: next } }),
		]),
	}
}
