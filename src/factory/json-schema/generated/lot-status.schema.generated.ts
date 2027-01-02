// Generated from lot-status.schema.json by npm run schema:generate. Do not edit.

import type {
	LotExitDamaged,
	LotExitError,
	LotExitUsage,
	LotExitVersion,
} from './lot-exit.schema.generated.ts'
import type { RiskLineClass, RiskLineEffort, RiskLineReason } from './risk-line.schema.generated.ts'
import type { ScopeChange } from './scope-change.schema.generated.ts'

/** The answer of lot status, wait and stop --json */
export type LotStatus =
	| LotStatusJson
	| LotStatusMovedAside
	| LotExitDamaged
	| LotExitError
	| LotExitUsage

export type LotStatusBase = {
	ref: string
	commit: string
	branch?: string
}

export type LotStatusBeyondCapRow = {
	round: number
	by: string
	reason: string
}

export type LotStatusCheckName =
	| 'tdd-red'
	| 'tdd-green'
	| 'tdd-green-and-gate-fast'
	| 'gate-fast'
	| 'gate-full'
	| 'contrib'

export type LotStatusChecks = {
	worktree: LotStatusWorktreeCheck | null
	link: LotStatusLinkCheck | null
	wouldRefuse: readonly LotStatusRefusal[]
}

/** Where a lot's design stands. */
export type LotStatusDesign = {
	required: boolean
	reasons: readonly LotStatusDesignReason[]
	state: 'approved' | 'waived' | 'unapproved' | 'stale' | 'missing' | 'not-required'
	by: string | null
	uncovered: readonly LotStatusDesignReason[]
}

export type LotStatusDesignReason =
	| {
			kind: 'shared'
			glob: string
			path: string
	  }
	| {
			kind: 'entry'
	  }

/** The effective effort, where it came from, the derived class and whether the effort is below it. */
export type LotStatusEffort = {
	level: RiskLineEffort
	source: string
	riskClass: LotStatusRiskClass | null
	below: boolean
}

/** The lot's forecast as its readers show it (files only): its newest main line, and per other open lot the newer side. */
export type LotStatusForecast = {
	main?: LotStatusForecastLine
	pairs: readonly LotStatusForecastPair[]
}

export type LotStatusForecastConflict = {
	path: string
	kind: string
	lines: readonly (readonly number[])[]
}

/** One comparison of a forecast run, as the forecast record holds it. */
export type LotStatusForecastLine = {
	schema: 1
	run: string
	at: string
	trigger: LotStatusForecastTrigger
	of: number
	self: LotStatusForecastSide
	main: LotStatusForecastMain
	against: string
	other?: LotStatusForecastSide
	verdict: LotStatusForecastVerdict
	shared?: readonly string[]
	conflicts?: readonly LotStatusForecastConflict[]
	more?: number
	moreShared?: number
	reason?: string
}

export type LotStatusForecastMain = {
	ref: string
	commit: string | null
}

export type LotStatusForecastPair = {
	lot: string
	line: LotStatusForecastLine
	from: 'self' | 'other'
}

export type LotStatusForecastSide = {
	commit: string | null
	snapshot: string | null
	dirty: boolean | null
}

export type LotStatusForecastTrigger = 'start' | 'scope' | 'gate' | 'forecast' | 'land'

export type LotStatusForecastVerdict = 'clean' | 'exclusive' | 'conflict' | 'unknown'

export type LotStatusHandoverEntryState = 'pending' | 'committed' | 'abandoned'

/** The status of a lot. `forecast` only where the verb computes it (lot status). */
export type LotStatusJson = {
	schema: LotExitVersion
	lot: string
	index: string
	feature: string
	repository: string
	branch: string
	base: LotStatusBase
	worktree: string | null
	folder: string
	state: LotStatusState
	since: string
	limit: boolean
	runner: LotStatusRunner
	position: LotStatusPosition | null
	questions: readonly LotStatusQuestion[]
	answered: number
	handover: {
		name: string
		state: LotStatusHandoverEntryState
	} | null
	effort: LotStatusEffort | null
	simulated: boolean
	scenario: string | null
	checks: LotStatusChecks
	notes: readonly string[]
	scope: LotStatusScope
	next: string | null
	also: readonly string[]
	station: LotStatusStation | null
	rounds: LotStatusRounds
	stack?: string
	design?: LotStatusDesign
	kept: LotStatusKept
	session: LotStatusSession | null
	reopened?: LotStatusReopened
	tests?: string
	forecast?: LotStatusForecast
}

/** The lot kept on purpose: who, when and why, or the keep file that cannot be trusted; null when not kept. */
export type LotStatusKept =
	| {
			reason: string
			by: string
			at: string
	  }
	| {
			unreadable: number
	  }
	| {
			unreadableFile: string
	  }
	| null

export type LotStatusLinkCheck = 'present' | 'missing' | 'dangling' | 'wrong'

/** A damaged lot stopped: its folder moved aside whole. */
export type LotStatusMovedAside = {
	schema: LotExitVersion
	lot: string
	state: 'moved-aside'
	damage: string
	folder: string
}

export type LotStatusPosition = {
	step: number
	of: number
	station: string | null
	round: number | null
}

export type LotStatusQuestion = {
	id: string
	audience: LotStatusQuestionAudience
	station: string
	text: string
	options?: readonly string[]
	details?: string
	ask?: string
	asked: string
}

export type LotStatusQuestionAudience = 'caller' | 'person'

export type LotStatusQuestionRecord = {
	id: string
	audience: LotStatusQuestionAudience
	station: string
	text: string
	options?: readonly string[]
	details?: string
	ask?: string
}

export type LotStatusRefusal = {
	field: string
	rule: LotStatusRefusalRule
	detail: string
}

export type LotStatusRefusalRule =
	| 'shape'
	| 'repository'
	| 'branch-name'
	| 'branch-exists'
	| 'base'
	| 'plan'
	| 'spec-heading'
	| 'scope'
	| 'behaviour'
	| 'lots-outside-scope'
	| 'lots-overlap'
	| 'scope-not-covered'
	| 'overlap'
	| 'public-text'
	| 'wiring'

/** A reopened lot: when, why, the landing it supersedes and the reopen round. */
export type LotStatusReopened = {
	at: string
	reason: string
	number: number
	head: string
	round: number
}

export type LotStatusRiskClass = {
	class: RiskLineClass
	at: string
	reasons: readonly RiskLineReason[]
}

/** Snapshots, the cap, the go-aheads above it, the independent rounds. */
export type LotStatusRounds = {
	review: number
	cap: number | null
	effort: RiskLineEffort | null
	steps: number
	beyondCap: readonly LotStatusBeyondCapRow[]
	independent: number
}

export type LotStatusRunner = 'manual' | 'simulated'

/** The lot's scope: the brief's, the effective one, the changes and the count of lines that do not read. */
export type LotStatusScope = {
	brief: readonly string[]
	effective: readonly string[] | null
	changes: readonly ScopeChange[]
	unreadable?: number
}

/** The driving session: its counts, budget, tokens, due, renewal and running station. */
export type LotStatusSession = {
	started: {
		at: string
		hosts: readonly string[]
	} | null
	steps: number
	rounds: number
	stations: number
	tokens: {
		value: number | null
		exact: boolean
		notExact: number
		stations: number
	}
	budget: {
		steps: number
		rounds: number
	}
	due: 'steps' | 'rounds' | null
	renew: {
		at: string
		reason: string
		due: 'steps' | 'rounds' | null
		forced: boolean
		partial: boolean
	} | null
	running: {
		run: string
		station: string
		at: string
	} | null
}

export type LotStatusState =
	| 'working'
	| 'ready'
	| 'failed'
	| 'canceled'
	| 'input-required'
	| 'committed'

/** The next station the records walk to. */
export type LotStatusStation = {
	kind: LotStatusStationKind
	station: string | null
	check: LotStatusCheckName | null
	step: number | null
	round: number | null
	why: string
	unplaced: number
	noEnd: readonly string[]
}

export type LotStatusStationKind =
	| 'none'
	| 'answer'
	| 'running'
	| 'station'
	| 'check'
	| 'snapshot'
	| 'question'
	| 'handover-write'
	| 'land'
	| 'unknown'

export type LotStatusWorktreeCheck = 'present' | 'missing' | 'removed'
