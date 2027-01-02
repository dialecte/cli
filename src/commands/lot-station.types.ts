import type { RunnerAttestation } from '../factory/runner/runner-attestation.types.ts'
import type { LotEvent } from '../lib/events/event.types.ts'
import type { RunnerRecord } from '../lib/events/runner-attestation.types.ts'
import type { StationRequest } from '../lib/events/station-event.types.ts'
import type { HostAdapter } from '../lib/host/host.types.ts'
import type { OwnChange } from '../lib/review-rounds/own-change.types.ts'
import type { HandoffOutcome } from '../lib/session/lot-handoff.constants.ts'
import type { ReopenedLanding } from '../lib/store/reopen-lot.types.ts'
import type { LotIdentity, LotStateName } from '../lib/store/store.types.ts'

/** What `lot station` is called with: the folder it runs in, its words, and the clock (injected by the tests only). */
export type LotStationParams = {
	cwd: string
	/** The words after `lot station`: `<id> start <station> ...`, `<id> end <station> ...` or `<id> --from <file>`. */
	argv: string[]
	now?: Date
	/** Where a reopen takes an approved change request out of the queue; the repository's host when left out. */
	host?: HostAdapter
	/** What the runner alone hands in process: no command word or file can fill it. */
	runner?: RunnerAttestation
}

/** What a call recorded: a new event or one already there, its run, the command to run next (an end's: none). */
export type StationOutcome = {
	recorded: 'new' | 'already'
	run: string
	next: string | null
	/** A start that reopened the lot (or found it reopened): the landing it supersedes and the reopen round. */
	reopened?: Pick<ReopenedLanding, 'number' | 'head' | 'round'>
	/** What an end with `--handoff` did with its record. */
	handoff?: HandoffOutcome
}

/** What deciding a call needs: the request, the lot and its state, the event it would write, the events in the file. */
export type StationCall = {
	request: StationRequest
	identity: LotIdentity
	state: LotStateName
	event: LotEvent
	events: LotEvent[]
}

/** A call decided: the event to write with its outcome, the outcome of one already there, or a refusal (exit 2). */
export type StationDecision =
	| { write: LotEvent; outcome: StationOutcome }
	/** An end of a run: the start it closes, handed to the attestation check. */
	| { write: LotEvent; outcome: StationOutcome; closes: LotEvent }
	| { outcome: StationOutcome }
	| { refusal: string[] }

/** What a station end leaves to say (R2): the line, and the `--json` `open` of an open edit start or `openWarning` flag. */
export type OpenEditNote = {
	line: string
	/** The open edit start and its end command (absent when the read failed). */
	open?: { station: string; run: string; at: string; end: string }
	/** True when the open start could not be read: `line` is the `!` line, `openWarning` under `--json`. */
	unread?: true
}

/** The state an end carries of the worktree it hands over, and of its tdd ledger. */
export type StationState = {
	stateHash?: string
	stateTree?: string
	/** The commit the lot is measured from when the tree was read; absent when it cannot be read. */
	lotBase?: string
	/** The fingerprint of what the lot changes. */
	change?: string
	/** The same over its test code alone. */
	tests?: string
	ledgerEntries?: number
	ledgerTail?: string
	/** The key of what judges a green of the tree (`judgedKeyOf`); absent when it cannot be read. */
	judgedKey?: string
}

/** What a call's checks could not settle: one printed line per check, and the reason its event holds. */
export type Unchecked = { lines: string[]; reason: string }

/** What one check left unsettled: its printed line and its reason. */
export type UncheckedNote = { line: string; reason: string }

/** What an end's checks hand on to its event and its answer. */
export type EndChecks = {
	runner?: RunnerRecord
	state?: StationState
	unchecked?: Unchecked
	/** The `!` line of an end written without its change and tests fingerprints: beside `unchecked`, never in the event. */
	contentLine?: string
}

/** What an end reads of the content it hands over: its fingerprints, or the line saying why it has none. */
export type EndContent = { fields?: OwnChange; line?: string }
