/**
 * The lot a session verb (`lot session start`, `lot renew`) acts on: resolved, its records checked, its events and
 * station records read once, its session derived (CB1 sections 5.1 and 5.2).
 */
import { basename, join } from 'node:path'

import { EVENT_LINE_LIMIT } from '../lib/events/events.constants.ts'
import { readEvents } from '../lib/events/read-events.ts'
import { makeEnvelope, writeEvent } from '../lib/events/write-event.ts'
import { readStoreEntries } from '../lib/handover/handover-store-read.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { readCliVersion } from '../lib/read-cli-version.ts'
import { lotSessionOf } from '../lib/session/lot-session.ts'
import { lotFailureExit, lotRefusalExit } from '../lib/store/lot-exits.ts'
import { readCheckedLotState, registryOfLotFolder } from '../lib/store/lot-records.ts'
import { lotState } from '../lib/store/lot-state.ts'
import { noLotRefusal, requiredLotOf } from '../lib/store/resolve-lot.ts'
import { readStationRecords } from '../lib/store/station-records.ts'
import { DAMAGED_TEXTS, STORE_FILES } from '../lib/store/store.constants.ts'
import { SESSION_EVENT_BY, SESSION_WRITE_FAILED } from './lot-session-target.constants.ts'

import type { CommandResult } from '../lib/command-result.types.ts'
import type { LotEvent } from '../lib/events/event.types.ts'
import type { SessionTarget } from './lot-session-target.types.ts'

/** The lot `id` names for a session verb, or the refusal (exit 2) of an unknown, ambiguous or damaged one. */
export function sessionTargetOf(params: {
	id: string
	cwd: string
	json: boolean
}): SessionTarget | CommandResult {
	const { id, json } = params
	const required = requiredLotOf({ argument: id, cwd: params.cwd, mode: 'write' })
	if ('exitCode' in required) return lotRefusalExit({ lines: required.lines, json })
	const lotFolder = required.lot
	const registry = registryOfLotFolder(lotFolder)
	const entries = readStoreEntries(registry)
	const checked = readCheckedLotState({ lotFolder, registry, entries })
	if (checked === undefined) return lotRefusalExit({ lines: [noLotRefusal(id)], json })
	if ('damage' in checked)
		return lotRefusalExit({
			lines: [
				fillMessage({
					template: DAMAGED_TEXTS.state,
					values: { name: basename(lotFolder), reason: checked.damage },
				}),
			],
			json,
		})
	const { input } = checked
	const { events } = readEvents({ file: join(lotFolder, STORE_FILES.events) })
	const { timeline } = readStationRecords({ lotFolder, input, events })
	return {
		lotFolder,
		name: input.identity.name,
		state: lotState(input).state,
		input,
		keep: checked.keep,
		entries,
		events,
		timeline,
		session: lotSessionOf({ events, timeline }),
	}
}

/** Appends one session-verb event (`fields` after the envelope): the time it holds; the exit 1 answer when it cannot be written. */
export function writeSessionEvent(params: {
	target: SessionTarget
	kind: string
	fields: Record<string, unknown>
	verb: string
	json: boolean
	now: Date | undefined
}): { at: string } | CommandResult {
	const { target, now } = params
	const file = join(target.lotFolder, STORE_FILES.events)
	const event: LotEvent = {
		...makeEnvelope({
			lot: target.name,
			kind: params.kind,
			by: SESSION_EVENT_BY,
			cli: readCliVersion(),
			simulated: target.input.identity.simulated,
			hostEvent: null,
			now:
				now === undefined
					? undefined
					: function givenTime() {
							return now
						},
		}),
		...params.fields,
	}
	try {
		writeEvent({ file, event, limit: EVENT_LINE_LIMIT })
		return { at: event.at }
	} catch (error) {
		return lotFailureExit({
			lines: [
				fillMessage({
					template: SESSION_WRITE_FAILED,
					values: { verb: params.verb, file, message: (error as Error).message },
				}),
			],
			json: params.json,
		})
	}
}
