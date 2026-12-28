/** The script a fake ACP agent plays (design SO4-A section 13): what it answers, and what each turn does. */
import type { PrintAgent } from '../fallback/print-agent.types.ts'

export type FakeEffortScript = { values: readonly string[]; current: string }

/** A model the fake offers; `effort` is present only for the models that offer an effort option. */
export type FakeModelScript = { value: string; effort?: FakeEffortScript }

export type FakeSessionScript = {
	sessionId: string
	models: readonly FakeModelScript[]
	/** The current model of a fresh session. */
	model: string
	modes: readonly string[]
	mode: string
	/** `resume` brings the model back to `model` (the adapter's own start). */
	resetModelOnResume?: boolean
	/** Option ids whose `set_config_option` is accepted and not applied. */
	ignoredOptions?: readonly string[]
	/** `set_config_option` answers a JSON-RPC error with this message. */
	setOptionError?: string
	/** Updates replayed as `session/update` notifications on `session/load`. */
	replayOnLoad?: readonly Record<string, unknown>[]
	/** `session/new` answers auth-required (`-32000`) with this message. */
	authRequiredOnNew?: string
	/** The agent exits with code 1 when it gets `session/new`, without answering. */
	exitOnNew?: boolean
	/** `session/new` fails with this message when its `_meta` holds a sandbox. */
	failNewWhenSandbox?: string
	/** The id the effort option carries (default `effort`); its ACP category stays `thought_level`. */
	effortConfigId?: string
	/** The session answers advertise no `configOptions`. */
	omitConfigOptions?: boolean
	/** The id the mode option carries (default `mode`); its ACP category stays `mode`. */
	modeConfigId?: string
	/** The session answers carry no `sessionId`. */
	omitSessionId?: boolean
	/** The `configOptions` carry no mode option. */
	omitModeOption?: boolean
}

/** One thing the fake does during a turn, in order. */
export type FakeTurnStep =
	| { kind: 'chunk'; text: string }
	| { kind: 'usage'; used: number; size: number; cost?: { amount: number; currency: string } }
	| { kind: 'notification'; method: string; params: unknown }
	/** `sessionId` replaces the session's own id on the update (a notification about another session). */
	| { kind: 'mode-update'; modeId: string; sessionId?: string }
	| { kind: 'config-mode-update'; value: string; sessionId?: string }
	| {
			kind: 'permission'
			options: readonly { optionId: string; name: string; kind: string }[]
			/** What the request says of the tool call; the fake's own id when left out. */
			toolCall?: {
				kind?: string
				title: string
				locations?: readonly { path: string }[]
				rawInput?: unknown
			}
	  }
	| { kind: 'fs-read'; path: string }
	| { kind: 'raw-line'; line: string }
	| {
			kind: 'spawn-child'
			ignoreTerm: boolean
			detached: boolean
			/** The child inherits the agent's stdout and stderr (it holds the pipes). */
			inheritStdio?: boolean
			/** The child ends by itself after this long (default: it runs until killed). */
			lifetimeMs?: number
	  }
	| { kind: 'stderr'; text: string }
	/** Writes the file, its folders with it; `path` is relative to the folder the fake was started in. */
	| { kind: 'write-file'; path: string; text: string }
	| { kind: 'wait-for-cancel' }
	/** Holds the turn for a while: another message can arrive meanwhile. */
	| { kind: 'pause'; milliseconds: number }
	/** Holds the turn until the file exists: the case releases it. */
	| { kind: 'wait-for-file'; path: string }

/** The `usage` of a prompt result: an agent may leave a part out or send it as `null`. */
export type FakeUsage = Partial<
	Record<
		'inputTokens' | 'outputTokens' | 'cachedReadTokens' | 'cachedWriteTokens' | 'totalTokens',
		number | null
	>
>

/** How a turn ends. */
export type FakeTurnEnd =
	| {
			kind: 'result'
			stopReason: string
			usage?: FakeUsage
			modelUsage?: readonly { model: string; token_count: number }[]
			/** The answer reports the model the session is set to as the one that served, in place of `modelUsage`. */
			servesSetModel?: true
	  }
	| { kind: 'error'; code: number; message: string; data?: Record<string, unknown> }
	| { kind: 'exit'; code: number }
	| { kind: 'cancelled' }

export type FakeTurn = {
	steps: readonly FakeTurnStep[]
	end: FakeTurnEnd
	/** The turn goes on through a `session/cancel`, as if the agent never read it. */
	ignoreCancel?: boolean
}

export type FakeAcpScript = {
	initialize: {
		protocolVersion: number
		/** Absent: the answer holds no `agentInfo`. */
		agentInfo?: { name: string; version: string }
		agentCapabilities: Readonly<Record<string, unknown>>
		authMethods?: readonly { id: string; name: string }[]
		/** On `initialize` the fake plays these steps, then exits with this code without answering. */
		exitInstead?: { steps: readonly FakeTurnStep[]; code: number }
	}
	/** The environment variables the fake logs at start. */
	loggedEnvKeys: readonly string[]
	session: FakeSessionScript
	/** One turn per `session/prompt`, in order. */
	turns: readonly FakeTurn[]
	/** `session/close` is answered (otherwise `-32601`). */
	answerClose: boolean
	/** `session/close` is answered once this file exists: the case holds the close and releases it. */
	closeGate?: string
	/** `session/close` is answered after this long (default: at once). */
	closeAfterMs?: number
}

/** What the fake plays as the agent's print form (`-p`). */
export type FakePrintScript = {
	stdoutLines: readonly string[]
	stderrLines?: readonly string[]
	/** Default 0. */
	exitCode?: number
	/** Held this long after the log line, before anything is printed. */
	delayMs?: number
}

/** A print fake ready to run: its row, what it logged, and its removal. */
export type FakePrintAgent = {
	agent: PrintAgent
	/** What the fake logged so far, in order. */
	log(): readonly FakeLogEntry[]
	dispose(): void
}

/** One line of the fake's log: its start, or a message it received. */
export type FakeLogEntry =
	| { kind: 'start'; pid: number; env: Readonly<Record<string, string | undefined>> }
	| { kind: 'received'; message: Readonly<Record<string, unknown>> }
	| { kind: 'child'; pid: number }
	/** A `session/prompt` is about to be answered (result, error or cancelled); `turn` counts from 0. */
	| { kind: 'turn-ended'; turn: number }
	/** The fake ran in print form: its folder, the words after its script, its input, the runner marker of its environment. */
	| {
			kind: 'print'
			cwd: string
			argv: readonly string[]
			stdin: string
			runnerAgent: string | undefined
	  }
