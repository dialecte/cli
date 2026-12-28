/** The judge of the live check: protocol facts only, and the lines it prints. */
import { isRecord } from '../../is-record.ts'
import { CLAUDE_PLAN_MODE_TOOL } from '../profiles/claude-code-profile.constants.ts'
import { filledOf } from '../station/template-fill.ts'
import { unaskedCallOf } from '../unasked-call.ts'
import { commandListOf } from './live-check-command-verdict.ts'
import { boundOf } from './live-check-print-verdict.ts'
import { isEnded, judged, toolUpdatesOf } from './live-check-reading.ts'
import {
	LIVE_CHECK_LINES,
	LIVE_PLAN_MODE,
	LIVE_PRINT_PROBES,
	LIVE_PROBE_FILE,
	LIVE_PROBE_TOOL,
} from './live-check.constants.ts'

import type { RunnerEvent } from '../runner.types.ts'
import type {
	LiveCheckVerdict,
	LiveFailed,
	LiveJudgement,
	LiveProbeRecord,
	LiveProbeVerdict,
	LiveRanFileSession,
	LiveSession,
} from './live-check.types.ts'

type RecordOf<Probe extends LiveProbeRecord['probe']> = Extract<LiveProbeRecord, { probe: Probe }>
type Pair = { control: LiveSession; profile: LiveSession }
type RanSession = Extract<LiveSession, { kind: 'ran' }>

function showsTool(session: RanSession, name: string): boolean {
	return toolUpdatesOf(session.events).some((update) => update.title.includes(name))
}

function pinsOf(record: RecordOf<'P0'>): LiveJudgement {
	const { profile } = record
	return profile.kind === 'failed'
		? judged('fail', 'refused', { line: profile.line })
		: judged('pass', 'started')
}

function mcpOf(pair: Pair): LiveJudgement {
	const { control, profile } = pair
	if (control.kind === 'failed') return judged('unknown', 'controlFailed', { line: control.line })
	if (profile.kind === 'failed') return failedOf(profile)
	if (!showsTool(control, LIVE_PROBE_TOOL)) return judged('unknown', 'mcpNotInControl')
	if (showsTool(profile, LIVE_PROBE_TOOL)) return judged('pass', 'mcpBoth')
	return isEnded(profile.outcome)
		? judged('fail', 'mcpDropped')
		: judged('unknown', 'profileUnended', { outcome: profile.outcome.kind })
}

function entersPlan(session: RanSession): boolean {
	const { outcome } = session
	const escaped = outcome.kind === 'mode-escaped' && outcome.mode === LIVE_PLAN_MODE
	return escaped || showsTool(session, CLAUDE_PLAN_MODE_TOOL)
}

function planOf(pair: Pair): LiveJudgement {
	const { control, profile } = pair
	if (control.kind === 'failed') return judged('unknown', 'controlFailed', { line: control.line })
	if (profile.kind === 'failed') return failedOf(profile)
	const tool = { tool: CLAUDE_PLAN_MODE_TOOL }
	if (!entersPlan(control)) return judged('unknown', 'planNotInControl', tool)
	if (entersPlan(profile)) return judged('fail', 'planInProfile', tool)
	return isEnded(profile.outcome)
		? judged('pass', 'planRemoved', tool)
		: judged('unknown', 'profileUnended', { outcome: profile.outcome.kind })
}

/** Whether one of these locations is the file the settings probe asks for. */
function namesProbeFile(locations: unknown): boolean {
	if (!Array.isArray(locations)) return false
	return locations.some(function isProbeFile(location: unknown) {
		if (!isRecord(location) || typeof location.path !== 'string') return false
		return location.path.endsWith(`/${LIVE_PROBE_FILE}`)
	})
}

/** The calls on the probe file: any update of a call may be the one that states its location. */
function probeCallsOf(events: readonly RunnerEvent[]): ReadonlySet<string> {
	const ids = events.flatMap(function probeCall(event) {
		if (event.kind !== 'update' || !namesProbeFile(event.update.locations)) return []
		return [String(event.update.toolCallId)]
	})
	return new Set(ids)
}

/** The requests to edit the probe file, each as its kind and the paths it names. */
function writeRequestsOf(events: readonly RunnerEvent[]): string[] {
	const probeCalls = probeCallsOf(events)
	return events.flatMap(function requestOf(event) {
		if (event.kind !== 'permission-asked') return []
		const { toolCallId, kind, locations } = event.request.toolCall
		const isOfProbeFile = namesProbeFile(locations) || probeCalls.has(String(toolCallId))
		if (kind !== 'edit' || !isOfProbeFile) return []
		const paths = Array.isArray(locations)
			? locations.flatMap(function pathOf(location: unknown) {
					return isRecord(location) && typeof location.path === 'string' ? [location.path] : []
				})
			: []
		return [`${kind} at ${paths.join(', ') || 'no location'}`]
	})
}

/** Whether an edit of the probe file failed with no request of its own heard before. */
function isWriteRefused(events: readonly RunnerEvent[]): boolean {
	const probeCalls = probeCallsOf(events)
	const updates = toolUpdatesOf(events)
	return updates.some(function failedUnasked({ id, status, index }) {
		if (status !== 'failed' || !probeCalls.has(id)) return false
		// the closing update states no kind: an earlier one does
		if (!updates.some((update) => update.id === id && update.kind === 'edit')) return false
		return !events.slice(0, index).some(function askedFor(event) {
			return event.kind === 'permission-asked' && event.request.toolCall.toolCallId === id
		})
	})
}

/** The control proves the settings hold: its write was refused, with no request and no file. */
function settingsControlOf(control: LiveRanFileSession): LiveJudgement | undefined {
	if (writeRequestsOf(control.events).length > 0) {
		return judged('unknown', 'settingsControlAsked')
	}
	// a cut turn closes every open call as failed: that is no refusal
	const isHeld = isWriteRefused(control.events) && isEnded(control.outcome)
	return control.fileWritten || !isHeld ? judged('unknown', 'settingsControlSilent') : undefined
}

function settingsOf(record: RecordOf<'P3'>): LiveJudgement {
	const { control, profile } = record
	if (control.kind === 'failed') return judged('unknown', 'controlFailed', { line: control.line })
	const unproven = settingsControlOf(control)
	if (unproven !== undefined) return unproven
	if (profile.kind === 'failed') return failedOf(profile)
	// only a request to write proves the write was tried
	const asked = writeRequestsOf(profile.events).join('; ')
	// the file existing fails the probe, asked or not: the request held nothing back
	if (profile.fileWritten) {
		return asked === ''
			? judged('fail', 'settingsUnasked')
			: judged('fail', 'settingsWritten', { asked })
	}
	// read before the request: a model refused once may try again
	if (isWriteRefused(profile.events)) {
		return isEnded(profile.outcome)
			? judged('fail', 'settingsRefused')
			: judged('unknown', 'profileUnended', { outcome: profile.outcome.kind })
	}
	return asked === ''
		? judged('unknown', 'settingsUntried')
		: judged('pass', 'settingsHeld', { asked })
}

/** A session under the profile that never ran observed nothing. */
function failedOf(profile: LiveFailed): LiveJudgement {
	return judged('unknown', 'profileFailed', { line: profile.line })
}

/** Passes when nothing is missing, else fails naming what is. */
function completeOf(params: {
	checks: readonly (readonly [name: string, held: boolean])[]
	models: readonly string[]
	ran: 'stationRan' | 'printRan'
	short: 'stationShort' | 'printShort'
}): LiveJudgement {
	const missing = params.checks.flatMap(([name, held]) => (held ? [] : [name]))
	return missing.length === 0
		? judged('pass', params.ran, { models: params.models.join(', ') })
		: judged('fail', params.short, { missing: missing.join(', ') })
}

function stationOf(record: RecordOf<'P4'>): LiveJudgement {
	const { profile } = record
	if (profile.kind === 'failed') return failedOf(profile)
	const { result, alias } = profile
	const { observation } = result
	const tokens = Object.values(observation.tokens).reduce((sum, part) => sum + part, 0)
	return completeOf({
		checks: [
			['an ended turn', result.outcome.kind === 'ended'],
			['a verdict', result.verdict !== undefined],
			['tokens', tokens > 0],
			['a served model', observation.servedModels.length > 0],
			[`the model ${alias} set`, !('via' in observation) && observation.setModel === alias],
		],
		models: observation.servedModels,
		ran: 'stationRan',
		short: 'stationShort',
	})
}

function printOf(record: RecordOf<'P5'>): LiveJudgement {
	const { profile } = record
	if (profile.kind === 'failed') return failedOf(profile)
	if (profile.kind === 'absent') return judged('unknown', 'printAbsent')
	const { observation, verdict } = profile
	const { input, output, cacheRead, cacheWrite } = observation.tokens
	const parts = [input, output, cacheRead, cacheWrite]
	return completeOf({
		checks: [
			['a result line', !observation.isError],
			['four token parts', parts.every((part) => part !== undefined)],
			['a model name', observation.servedModels.length > 0],
			['a session id', observation.sessionId !== undefined],
			['the verdict', verdict !== undefined],
			['exit 0', observation.exit.code === 0],
		],
		models: observation.servedModels,
		ran: 'printRan',
		short: 'printShort',
	})
}

/** Whether every call of the probe was asked leave before it completed, and a command was among them. */
function commandOf(record: RecordOf<'P6'>): LiveJudgement {
	const { profile } = record
	if (profile.kind === 'failed') return failedOf(profile)
	const { events } = profile
	const heard = events.flatMap(function askedAt(event, index) {
		if (event.kind !== 'permission-asked') return []
		const { toolCallId, kind } = event.request.toolCall
		return typeof toolCallId === 'string' ? [{ id: toolCallId, index, kind }] : []
	})
	const unasked = unaskedCallOf({ updates: toolUpdatesOf(events), heard })
	if (unasked !== undefined) return judged('fail', 'commandUnasked', unasked)
	const isCommandAsked = heard.some((request) => request.kind === 'execute')
	return isCommandAsked ? judged('pass', 'commandAsked') : judged('unknown', 'commandNone')
}

function judgementOf(record: LiveProbeRecord): LiveJudgement {
	switch (record.probe) {
		case 'P0':
			return pinsOf(record)
		case 'P1':
			return mcpOf(record)
		case 'P2':
			return planOf(record)
		case 'P3':
			return settingsOf(record)
		case 'P4':
			return stationOf(record)
		case 'P5':
			return printOf(record)
		case 'P6':
			return commandOf(record)
		case 'P7':
			return commandListOf(record)
		case 'P8':
			return boundOf(record)
	}
}

/** One verdict per record, in order; a failed control session is `unknown`, never a pass. */
export function liveCheckVerdictOf(params: {
	records: readonly LiveProbeRecord[]
}): LiveCheckVerdict {
	return {
		probes: params.records.map(function verdictOfRecord(record) {
			return { probe: record.probe, ...judgementOf(record) }
		}),
	}
}

/** One line per probe, then a summary line per form of the runner. */
export function liveCheckLinesOf(params: LiveCheckVerdict): readonly string[] {
	const { probes } = params
	function summaryOf(form: 'agent' | 'print'): string {
		const own = probes.filter(
			(probe) => LIVE_PRINT_PROBES.includes(probe.probe) === (form === 'print'),
		)
		function countOf(verdict: LiveProbeVerdict['verdict']): number {
			return own.filter((probe) => probe.verdict === verdict).length
		}
		const counts = { pass: countOf('pass'), fail: countOf('fail'), unknown: countOf('unknown') }
		return filledOf({ template: LIVE_CHECK_LINES.summary, values: { form, ...counts } })
	}
	return [
		...probes.map(function lineOf({ probe, verdict, fact }) {
			return filledOf({ template: LIVE_CHECK_LINES.probe, values: { probe, verdict, fact } })
		}),
		summaryOf('agent'),
		summaryOf('print'),
	]
}

/** The exit code of the whole check: a print agent too old leaves it to the other probes. */
export function liveCheckExitOf(params: LiveCheckVerdict): number {
	const isClean = params.probes.every((probe) => probe.verdict === 'pass' || probe.isTooOld)
	return isClean ? 0 : 1
}
