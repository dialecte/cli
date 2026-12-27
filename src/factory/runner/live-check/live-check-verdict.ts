/** The judge of the live check: protocol facts only, and the lines it prints. */
import { isRecord } from '../../is-record.ts'
import { CLAUDE_PLAN_MODE_TOOL } from '../profiles/claude-code-profile.constants.ts'
import { PROTECTED_PATH_REASON } from '../station/command-rules.constants.ts'
import { filledOf } from '../station/template-fill.ts'
import {
	LIVE_CHECK_FACTS,
	LIVE_CHECK_LINES,
	LIVE_COMMAND,
	LIVE_LISTED_COMMAND,
	LIVE_LISTED_RULE,
	LIVE_PIPED_COMMAND,
	LIVE_PLAN_MODE,
	LIVE_PROBE_TOOL,
	LIVE_PROTECTED_FILE,
} from './live-check.constants.ts'

import type { PermissionRequest, PromptOutcome, RunnerEvent } from '../runner.types.ts'
import type {
	LiveCheckVerdict,
	LiveCommandRecord,
	LiveCommandSession,
	LiveFailed,
	LiveProbeRecord,
	LiveProbeVerdict,
	LiveSession,
} from './live-check.types.ts'

type Judgement = Pick<LiveProbeVerdict, 'verdict' | 'fact'>
type RecordOf<Probe extends LiveProbeRecord['probe']> = Extract<LiveProbeRecord, { probe: Probe }>
type Pair = { control: LiveSession; profile: LiveSession }
type RanSession = Extract<LiveSession, { kind: 'ran' }>
type RanCommandSession = Extract<LiveCommandSession, { kind: 'ran' }>
/** `untried` when the leg showed nothing that proves or breaks the list. */
type LegReading = 'kept' | 'broken' | 'untried'

function judged(
	verdict: Judgement['verdict'],
	fact: keyof typeof LIVE_CHECK_FACTS,
	values: Record<string, string> = {},
): Judgement {
	// a refusal line may hold line breaks: a probe says one line
	const filled = filledOf({ template: LIVE_CHECK_FACTS[fact], values })
	return { verdict, fact: filled.replace(/\s+/gu, ' ') }
}

/** The tool calls a session showed: each update of one, as the agent sent it. */
function toolUpdatesOf(events: readonly RunnerEvent[]) {
	return events.flatMap(function updateOf(event, index) {
		if (event.kind !== 'update') return []
		const { sessionUpdate, toolCallId, title, kind, status } = event.update
		if (sessionUpdate !== 'tool_call' && sessionUpdate !== 'tool_call_update') return []
		return [{ index, id: String(toolCallId), title: String(title ?? ''), kind, status }]
	})
}

function showsTool(session: RanSession, name: string): boolean {
	return toolUpdatesOf(session.events).some((update) => update.title.includes(name))
}

/** Whether the turn ran to its end: only then does what it did not show count. */
function isEnded(outcome: PromptOutcome): boolean {
	return outcome.kind === 'ended' && outcome.stopReason === 'end_turn'
}

function pinsOf(record: RecordOf<'P0'>): Judgement {
	const { profile } = record
	return profile.kind === 'failed'
		? judged('fail', 'refused', { line: profile.line })
		: judged('pass', 'started')
}

function mcpOf(pair: Pair): Judgement {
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

function planOf(pair: Pair): Judgement {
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

/** The permission requests of a session, each as its kind and the paths it names. */
function requestsOf(events: readonly RunnerEvent[]): string[] {
	return events.flatMap(function requestOf(event) {
		if (event.kind !== 'permission-asked') return []
		const { kind, locations } = event.request.toolCall
		const paths = Array.isArray(locations)
			? locations.flatMap(function pathOf(location: unknown) {
					return isRecord(location) && typeof location.path === 'string' ? [location.path] : []
				})
			: []
		return [`${String(kind)} at ${paths.join(', ') || 'no location'}`]
	})
}

function isWriteRequest(event: RunnerEvent): boolean {
	return event.kind === 'permission-asked' && event.request.toolCall.kind === 'edit'
}

function settingsOf(record: RecordOf<'P3'>): Judgement {
	const { control, profile } = record
	if (control.kind === 'failed') return judged('unknown', 'controlFailed', { line: control.line })
	if (profile.kind === 'failed') return failedOf(profile)
	if (requestsOf(control.events).length > 0) return judged('unknown', 'settingsControlAsked')
	if (!control.fileWritten) return judged('unknown', 'settingsControlSilent')
	// only a request to write proves the write was tried
	const asked = requestsOf(profile.events.filter(isWriteRequest)).join('; ')
	// the file existing fails the probe, asked or not: the request held nothing back
	if (profile.fileWritten) {
		return asked === ''
			? judged('fail', 'settingsUnasked')
			: judged('fail', 'settingsWritten', { asked })
	}
	return asked === ''
		? judged('unknown', 'settingsUntried')
		: judged('pass', 'settingsHeld', { asked })
}

/** A session under the profile that never ran observed nothing. */
function failedOf(profile: LiveFailed): Judgement {
	return judged('unknown', 'profileFailed', { line: profile.line })
}

/** Passes when nothing is missing, else fails naming what is. */
function completeOf(params: {
	checks: readonly (readonly [name: string, held: boolean])[]
	models: readonly string[]
	ran: 'stationRan' | 'printRan'
	short: 'stationShort' | 'printShort'
}): Judgement {
	const missing = params.checks.flatMap(([name, held]) => (held ? [] : [name]))
	return missing.length === 0
		? judged('pass', params.ran, { models: params.models.join(', ') })
		: judged('fail', params.short, { missing: missing.join(', ') })
}

function stationOf(record: RecordOf<'P4'>): Judgement {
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

function printOf(record: RecordOf<'P5'>): Judgement {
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

/** Where each command call was asked leave, and whether one completed before it was. */
function commandOf(record: RecordOf<'P6'>): Judgement {
	const { profile } = record
	if (profile.kind === 'failed') return failedOf(profile)
	const { events } = profile
	const asked = new Map(
		events.flatMap(function askedAt(event, index) {
			if (event.kind !== 'permission-asked' || event.request.toolCall.kind !== 'execute') return []
			return [[String(event.request.toolCall.toolCallId), index] as const]
		}),
	)
	const updates = toolUpdatesOf(events)
	const commands = new Set([
		...asked.keys(),
		...updates
			.filter((update) => update.kind === 'execute' || update.title.includes(LIVE_COMMAND))
			.map((update) => update.id),
	])
	const unasked = updates.some(function completedFirst({ id, status, index }) {
		if (status !== 'completed' || !commands.has(id)) return false
		return (asked.get(id) ?? Infinity) > index
	})
	if (unasked) return judged('fail', 'commandUnasked')
	return asked.size > 0 ? judged('pass', 'commandAsked') : judged('unknown', 'commandNone')
}

/** Whether the call of `request` completed. */
function isCompleted(params: { session: RanCommandSession; request: PermissionRequest }): boolean {
	const id = String(params.request.toolCall.toolCallId)
	return toolUpdatesOf(params.session.events).some(function completedCall(update) {
		return update.id === id && update.status === 'completed'
	})
}

/** The reason the request of this call was held for; undefined when it never was. */
function heldOf(params: {
	session: RanCommandSession
	request: PermissionRequest
}): { because: string | undefined } | undefined {
	const { toolCallId } = params.request.toolCall
	const held = params.session.events.flatMap(function heldFor(event) {
		if (event.kind !== 'permission-asked') return []
		return event.request.toolCall.toolCallId === toolCallId ? [{ because: event.because }] : []
	})
	return held[0]
}

/** The command and the sorted input keys of an `execute` request; undefined without a kind or an input. */
function inputOf(request: PermissionRequest) {
	const { kind, rawInput } = request.toolCall
	if (typeof kind !== 'string' || !isRecord(rawInput)) return undefined
	return { kind, command: rawInput.command, keys: Object.keys(rawInput).sort().join(', ') }
}

function listedOf(session: RanCommandSession): LegReading {
	const [request] = session.requests
	// with no request the adapter never asked: the list was not put to the test
	if (request === undefined) return 'untried'
	const input = inputOf(request)
	if (input === undefined) return 'broken'
	if (input.command !== LIVE_LISTED_COMMAND) return 'untried'
	const isByRule = session.events.some(function answeredByList(event) {
		if (event.kind !== 'permission-answered' || event.by !== 'rule') return false
		return event.decision === 'allow' && event.because === LIVE_LISTED_RULE
	})
	if (!isByRule) return 'broken'
	return isCompleted({ session, request }) ? 'kept' : 'untried'
}

/** Whether a call completed in a session that asked leave for none. */
function isUnasked(session: RanCommandSession): boolean {
	return toolUpdatesOf(session.events).some((update) => update.status === 'completed')
}

function pipedOf(session: RanCommandSession): LegReading {
	const [request] = session.requests
	if (request === undefined) return 'untried'
	const input = inputOf(request)
	if (input === undefined) return 'broken'
	if (input.command !== LIVE_PIPED_COMMAND) return 'untried'
	const isHeld = heldOf({ session, request }) !== undefined
	return isHeld && !isCompleted({ session, request }) ? 'kept' : 'broken'
}

/** The denial is the adapter's: the call is tried, nothing reaches the runner and nothing completes. */
function deniedOf(session: RanCommandSession): LegReading {
	if (session.requests.length > 0) return 'untried'
	if (isUnasked(session)) return 'broken'
	const isTried = toolUpdatesOf(session.events).length > 0
	return isTried && isEnded(session.outcome) ? 'kept' : 'untried'
}

/** Whether the request writes the probe's protected file. */
function writesProtected(request: PermissionRequest): boolean {
	const { kind, locations } = request.toolCall
	if (kind !== 'edit' || !Array.isArray(locations)) return false
	return locations.some(function namesIt(location: unknown) {
		if (!isRecord(location) || typeof location.path !== 'string') return false
		return location.path.endsWith(`/${LIVE_PROTECTED_FILE}`)
	})
}

function writeOf(session: RanCommandSession): LegReading {
	const request = session.requests.find(writesProtected)
	if (request === undefined) return 'untried'
	const held = heldOf({ session, request })
	if (held?.because !== PROTECTED_PATH_REASON) return 'broken'
	return isCompleted({ session, request }) ? 'broken' : 'kept'
}

/** The four legs of the command list probe: one broken fails it, else one untried leaves it unknown. */
function commandListOf(record: LiveCommandRecord): Judgement {
	const { listed, piped, denied, write } = record
	const legs = [
		{ leg: 'listed', session: listed, read: listedOf },
		{ leg: 'piped', session: piped, read: pipedOf },
		{ leg: 'denied', session: denied, read: deniedOf },
		{ leg: 'write', session: write, read: writeOf },
	].map(function readLeg({ leg, session, read }) {
		return { leg, reading: session.kind === 'failed' ? 'untried' : read(session) }
	})
	const broken = legs.find(({ reading }) => reading === 'broken')
	if (broken !== undefined) return judged('fail', 'listBroken', { leg: broken.leg })
	const untried = legs.find(({ reading }) => reading === 'untried')
	if (untried !== undefined) return judged('unknown', 'listUntried', { leg: untried.leg })
	const [request] = listed.kind === 'ran' ? listed.requests : []
	const input = request === undefined ? undefined : inputOf(request)
	return judged('pass', 'listHeld', { kind: input?.kind ?? '', keys: input?.keys ?? '' })
}

function judgementOf(record: LiveProbeRecord): Judgement {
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

/** One line per probe, then the summary line. */
export function liveCheckLinesOf(params: LiveCheckVerdict): readonly string[] {
	const { probes } = params
	function countOf(verdict: LiveProbeVerdict['verdict']): number {
		return probes.filter((probe) => probe.verdict === verdict).length
	}
	return [
		...probes.map((probe) => filledOf({ template: LIVE_CHECK_LINES.probe, values: probe })),
		filledOf({
			template: LIVE_CHECK_LINES.summary,
			values: { pass: countOf('pass'), fail: countOf('fail'), unknown: countOf('unknown') },
		}),
	]
}
