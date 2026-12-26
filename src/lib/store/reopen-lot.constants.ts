import { EDIT_STATIONS, STEP_STATIONS } from './next-station.constants.ts'

import type { StationName } from './next-station.types.ts'

/** The cause kinds whose latest transition decides whether a landed lot reads working (a reopen) or ready (its land). */
export const REOPEN_MARK_KINDS = ['reopen', 'ready'] as const

/** The stations a `--reopen` start takes: the edit stations that carry a `--step`. */
export const REOPEN_STATIONS: readonly StationName[] = EDIT_STATIONS.filter((station) =>
	STEP_STATIONS.includes(station),
)

/** The reason of the ready mark a land writes after a reopen; `{head}` the landed head's first 12 characters. */
export const READY_AGAIN_REASON = 'landed again at {head}'

/** The most characters of a `--reopen` reason. */
export const REOPEN_REASON_LIMIT = 200

/** The lines of `lot land` for a reopened lot; `{lot}` the lot's name, `{head}` the pushed head's first 12 characters. */
export const REOPEN_LAND_LINES = {
	readyUnrecorded:
		'lot land: {lot} is pushed at {head}, but its ready mark could not be recorded: dialecte lot land {lot} again records it',
} as const

/**
 * The lines of `lot station` and `lot delta` for a reopen. Placeholders: `{lot}` the lot's name, `{station}`, `{stations}`
 * (the reopening stations joined by " or "), `{number}` the change request's number, `{head}` and `{tip}` a commit's
 * first 12 characters, `{round}` the reopen round, `{step}` the asked step, `{steps}` the brief's step count, `{state}`
 * the state read, `{reason}` the host's reason (for `mergeUnknown`, why the merge cannot be read), `{folder}` the lot's folder, `{message}` the write's error text, `{problem}` the manifest
 * reader's sentence.
 */
export const REOPEN_LINES = {
	reopened:
		'lot station: {lot} reopened: change request #{number}, landed at {head}, is superseded; the lot reads working until lot land lands it again (reopen review round {round})',
	already:
		'lot station: {lot} is reopened already (change request #{number}): the start is recorded, no second reopen',
	dequeued:
		'change request #{number} was approved at {head}: taken back out of the queue (a draft again) before the reopen',
	notQueued:
		'change request #{number} is {state}: nothing can merge it, so the host is left as it is; lot land meets it as it does today',
	queueRefused:
		'lot station: the host refused to take change request #{number} out of the queue: {reason}: nothing written; run the start again',
	merged:
		'lot station: {lot} is merged (tip {tip}): there is nothing to reopen; dialecte lot close {lot} records it',
	mergeUnread:
		'lot station: {problem}, so whether {lot} is merged is not known: nothing was written; fix package.json, then run the start again',
	mergeUnknown:
		'lot station: whether {lot} is merged is not known: {reason}: nothing was written; repair what this line names, then run the start again',
	missing:
		'lot station: {lot} is ready: a start of {station} reopens it with --reopen "<why>" and --step <n>; nothing was written',
	noStep: 'lot station: --reopen needs --step <n>: the step the reopen places the lot in',
	stepRange: 'lot station: --step {step} is out of range: the brief has {steps} step(s)',
	nothingToReopen:
		'lot station: {lot} is {state}: there is nothing to reopen (only a ready lot that landed through its change request reopens)',
	notReopening: 'lot station: {station} reopens no lot: --reopen is for a start of {stations}',
	noChangeRequest:
		'lot station: {lot} holds no landed change request: there is nothing to reopen (a hand-over lot is stopped and started again as a fresh lot)',
	reopenFailed:
		'lot station: the reopen of {lot} could not be recorded in {folder}: {message}: nothing started',
	reopenedNoStart: ' (the reopen is recorded: run the start again to record the station)',
	deltaNoWorktree:
		'lot delta: round {round} is a reopen round: --worktree has no form for it; run dialecte lot delta {lot} --round {round}',
} as const

/** The refusals of `lot approve` for a reopened lot; `{lot}`, `{reason}` the reopen's, `{round}` the reopen round, `{next}` the next round, `{end}` the id of the approving end that names no round. */
export const REOPEN_APPROVE_LINES = {
	reopened:
		'lot approve: {lot} is reopened ({reason}): dialecte lot land {lot} lands it again first',
	noReview:
		'lot approve: {lot} was reopened and no approving review round covers it: dialecte lot status {lot} names the step; the reopen round is {round}',
	legacyEndNoRound:
		'lot approve: {lot} was reopened and no approving review round covers it: the approving reviewer end {end} names no round, so round {round} is not covered: dialecte lot status {lot} names the step',
	treeMoved:
		'lot approve: the head\'s tree is not the one reviewed in round {round} (a rebase onto a moved base is the usual cause): dialecte lot verify {lot} --by <who> --note "<why>" records that a person checked it, or the next round: dialecte lot snapshot {lot} --round {next} --beyond-cap --by <who> --reason <text>',
} as const

/** The suffix of the state line of a reopened lot: `{lot} working since {at}` then this; `{reason}` the reopen's. */
export const REOPEN_STATUS_SUFFIX = ' (reopened: {reason})'

/** The next line of a landed lot whose CI is red: `{failing}` the failing checks' names, `{name}` the lot's full name. */
export const REOPEN_FIX_NEXT =
	'fix {failing} in a reopened station: dialecte lot station {name} start test-writer --step <n> --reopen "<why>" (implementer for a production-only fix), then follow lot status; reproduce it by hand with dialecte gate --fast or vitest on the failing files'
