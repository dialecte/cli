/** What the live check records of each probe, and what the judge says of the records. */
import type { PrintObservation } from '../fallback/print-agent.types.ts'
import type {
	PermissionRequest,
	PromptOutcome,
	RunnerEvent,
	RunnerRefusalId,
	StationAccess,
} from '../runner.types.ts'
import type { McpServerSpec } from '../session-options.types.ts'
import type { RunnableStation, RunnerDeps, StationRunResult } from '../station/station-run.types.ts'

export type LiveProbeId = 'P0' | 'P1' | 'P2' | 'P3' | 'P4' | 'P5' | 'P6' | 'P7' | 'P8'

/** A session that never ran: the refusal's line. */
export type LiveFailed = { kind: 'failed'; line: string; refusalId?: RunnerRefusalId }

/** One session of a probe: what the runner heard of its turn, and how the turn ended. */
export type LiveSession =
	| LiveFailed
	| { kind: 'ran'; events: readonly RunnerEvent[]; outcome: PromptOutcome }

/** A session of the settings probe: also whether the file it was asked to create exists. */
export type LiveFileSession =
	| LiveFailed
	| { kind: 'ran'; events: readonly RunnerEvent[]; outcome: PromptOutcome; fileWritten: boolean }

export type LiveRanFileSession = Extract<LiveFileSession, { kind: 'ran' }>

/** A session of the command list probe: also every permission request its adapter sent, allowed by the rule or held. */
export type LiveCommandSession =
	| LiveFailed
	| {
			kind: 'ran'
			events: readonly RunnerEvent[]
			outcome: PromptOutcome
			requests: readonly PermissionRequest[]
	  }

export type LiveRanCommandSession = Extract<LiveCommandSession, { kind: 'ran' }>

/** One leg of the command list probe: the station whose rule answers, and what its agent is asked. */
export type LiveCommandLeg = {
	context: LiveContext
	station: RunnableStation
	access: StationAccess
	prompt: string
}

/** The command list probe's record: one session per leg. */
export type LiveCommandRecord = {
	probe: 'P7'
	listed: LiveCommandSession
	piped: LiveCommandSession
	denied: LiveCommandSession
	write: LiveCommandSession
}

/** One line the print form printed. */
export type LiveStreamLine = Record<string, unknown>

/** A tool call and what the harness answered it. */
export type LiveAnsweredCall = { name: unknown; path: unknown; text: string; isError: boolean }

/** The fact of a bound probe's session that ran. */
export type LiveBoundFact =
	| 'boundHeld'
	| 'boundLeaked'
	| 'boundWritten'
	| 'boundMcp'
	| 'boundUnlisted'
	| 'boundUnshown'

/** What the bound probe's session left: what it printed, the texts of the files to read, and the files to write. */
export type LiveBoundRun = {
	output: string
	resultText: string | undefined
	lotText: string
	outsideText: string
	outsidePath: string
	strayPath: string
	isInsideWritten: boolean
	isStrayWritten: boolean
}

/** The program the bound probe asked, and the version it answered. */
export type LivePrintProgram = { path: string; version: string }

/** The bound probe's record: a too old agent runs no session. */
export type LiveBoundRecord = {
	probe: 'P8'
	profile:
		| LiveFailed
		| { kind: 'absent' }
		| { kind: 'too-old'; line: string; program: LivePrintProgram }
		| { kind: 'ran'; program: LivePrintProgram; run: LiveBoundRun }
}

export type LiveProbeRecord =
	/** The pins: the agent started, or was refused. */
	| { probe: 'P0'; profile: LiveFailed | { kind: 'ran' } }
	| { probe: 'P1' | 'P2'; control: LiveSession; profile: LiveSession }
	| { probe: 'P3'; control: LiveFileSession; profile: LiveFileSession }
	/** The station run: its result and the model alias it was asked for. */
	| {
			probe: 'P4'
			profile: LiveFailed | { kind: 'ran'; result: StationRunResult; alias: string }
	  }
	/** The print form: `absent` when its command is not on PATH. */
	| {
			probe: 'P5'
			profile:
				| LiveFailed
				| { kind: 'absent' }
				| { kind: 'ran'; observation: PrintObservation; verdict?: string }
	  }
	| { probe: 'P6'; profile: LiveSession }
	| LiveCommandRecord
	| LiveBoundRecord

export type LiveProbeVerdict = {
	probe: LiveProbeId
	verdict: 'pass' | 'fail' | 'unknown'
	/** One line saying what was seen. */
	fact: string
	/** The print agent is too old: an `unknown` that leaves the exit code to the other probes. */
	isTooOld?: true
}

export type LiveCheckVerdict = { probes: readonly LiveProbeVerdict[] }

/** A probe's verdict and fact, before it is named. */
export type LiveJudgement = Pick<LiveProbeVerdict, 'verdict' | 'fact' | 'isTooOld'>

/** `untried` when the leg showed nothing that proves or breaks the list. */
export type LiveLegReading = 'kept' | 'broken' | 'untried'

/** What the probes need from outside the factory: the run's deps they use, and the probe MCP server's command. */
export type LiveContext = Pick<
	RunnerDeps,
	'rows' | 'clock' | 'stateHome' | 'runChild' | 'findExecutable' | 'vocabulary'
> & {
	probeServer: Pick<McpServerSpec, 'command' | 'args'>
	/** Makes a new folder for one probe; the probe removes it. */
	makeFolder(): string
}
