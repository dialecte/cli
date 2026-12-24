/** The hand-over run alive in a repository, or in a rehearsal clone. */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { gitFolderOf } from '../git.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { START_TIME_SHAPE } from '../pid-lock.constants.ts'
import { writerStateOf } from '../pid-lock.ts'
import { startTimesReadable } from '../process-start-time.ts'
import { readHandoverLock } from './handover-lock.ts'
import { readRunMarker } from './handover-run-marker.ts'
import { REHEARSAL_MARKER_FILE } from './handover.constants.ts'
import {
	HANDOVER_RUN_UNCONFIRMED,
	HANDOVER_RUN_UNCONFIRMED_REFUSAL,
	REHEARSAL_RUN_UNKNOWN,
} from './live-handover-run.constants.ts'

import type { PidCheck } from '../pid-lock.types.ts'
import type { HandoverRunMarker } from './handover.types.ts'
import type {
	LiveHandoverRun,
	RehearsalRun,
	UnconfirmedHandoverRun,
} from './live-handover-run.types.ts'

/**
 * The hand-over run alive in the worktree `root`: the folder the hand-over lock names when its run marker names a
 * confirmed live process (its pid held, started at the start time the marker records; a reused pid reads as no
 * run, a pid that runs with no start to compare answers `unconfirmed` with why); else, in a rehearsal clone, the folder its rehearsal marker names when the marker's owner runs with
 * the start time the marker holds (a `--keep` clone's leftover marker, a reused pid, a marker without `handover` or
 * `startTime` read as no run). Undefined when neither.
 */
export function readLiveHandoverRun(params: {
	root: string
	/** The reads a judgement of the marker's writer takes (a test's seam). */
	check?: PidCheck
}): LiveHandoverRun | UnconfirmedHandoverRun | undefined {
	const { root, check } = params
	const script = readHandoverLock(root)
	const marker = script === undefined ? undefined : readRunMarker(dirname(script))
	if (script !== undefined && marker !== undefined) {
		const state = writerStateOf({ writer: { pid: marker.pid, started: marker.startTime }, check })
		if (state === 'running') return { folder: dirname(script) }
		if (state === 'unconfirmed')
			return { unconfirmed: { reason: unconfirmedReasonOf({ marker, check }), pid: marker.pid } }
	}
	const run = readRehearsalRun({ markerPath: join(gitFolderOf(root), REHEARSAL_MARKER_FILE) })
	return run.state === 'alive' && run.handover !== undefined ? { folder: run.handover } : undefined
}

/** The refusal text for an unconfirmed run: the writer's pid and why; only a reason a retry can clear says "run again". */
export function unconfirmedRefusalOf(params: {
	unconfirmed: UnconfirmedHandoverRun['unconfirmed']
}): string {
	const { pid, reason } = params.unconfirmed
	return fillMessage({
		template: HANDOVER_RUN_UNCONFIRMED_REFUSAL,
		values: { pid: String(pid), reason },
	})
}

/** Why the run marker's writer cannot be told apart from another process holding its pid. */
function unconfirmedReasonOf(params: {
	marker: HandoverRunMarker
	check: PidCheck | undefined
}): string {
	const { marker, check } = params
	const values = { platform: process.platform }
	if (marker.startTime === undefined)
		return fillMessage({ template: HANDOVER_RUN_UNCONFIRMED.noStartTime, values })
	if (!(check?.startTimesReadable ?? startTimesReadable)())
		return fillMessage({ template: HANDOVER_RUN_UNCONFIRMED.unreadablePlatform, values })
	return fillMessage({ template: HANDOVER_RUN_UNCONFIRMED.unreadableStartTime, values })
}

/**
 * The rehearsal marker at `markerPath` read three ways: `unknown` with why when there is no marker, it does not parse,
 * it names no pid, or a running pid's start time cannot be compared (none in the marker, none read); `dead` when the
 * pid runs no more, or runs with another start time (a reused pid); else `alive`, with the hand-over folder it names.
 *
 * @intent tell a live rehearsal from a dead one, and say when it cannot tell
 * @internal
 */
export function readRehearsalRun(params: {
	markerPath: string
	/** Reads a pid's start time; default `processStartTime` (the tests stand in for it). */
	readStartTime?: (pid: number) => string | undefined
}): RehearsalRun {
	const { markerPath } = params
	if (!existsSync(markerPath))
		return { state: 'unknown', why: REHEARSAL_RUN_UNKNOWN.noMarker, pid: undefined }
	let marker: unknown
	try {
		marker = JSON.parse(readFileSync(markerPath, 'utf8'))
	} catch {
		return { state: 'unknown', why: REHEARSAL_RUN_UNKNOWN.unparsable, pid: undefined }
	}
	if (
		typeof marker !== 'object' ||
		marker === null ||
		!('pid' in marker) ||
		typeof marker.pid !== 'number'
	)
		return { state: 'unknown', why: REHEARSAL_RUN_UNKNOWN.noPid, pid: undefined }
	const { pid } = marker
	const recorded =
		'startTime' in marker && typeof marker.startTime === 'string' ? marker.startTime : undefined
	const state = writerStateOf({
		writer: { pid, started: recorded },
		check: { startTimeOf: params.readStartTime },
	})
	if (state === 'gone') return { state: 'dead', pid }
	if (state === 'unconfirmed')
		return {
			state: 'unknown',
			why: fillMessage({
				template: rehearsalUnknownTemplateOf(recorded),
				values: { pid: String(pid) },
			}),
			pid,
		}
	return {
		state: 'alive',
		pid,
		handover:
			'handover' in marker && typeof marker.handover === 'string' ? marker.handover : undefined,
	}
}

/** The `why` of a running rehearsal owner whose start cannot be compared: none recorded, one in another format, or one that cannot be read now. */
function rehearsalUnknownTemplateOf(recorded: string | undefined): string {
	if (recorded === undefined) return REHEARSAL_RUN_UNKNOWN.noStartTime
	if (START_TIME_SHAPE.test(recorded)) return REHEARSAL_RUN_UNKNOWN.unusableStartTime
	return REHEARSAL_RUN_UNKNOWN.unreadableStartTime
}
