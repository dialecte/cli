/**
 * `dialecte lot settings <id> [--json]` reads the two settings records of a lot; `--repin --by <who> --reason <text>`
 * pins its settings anew, a person's signature from the main checkout. No personal hash is ever printed, and every
 * refusal writes nothing.
 */
import { existsSync } from 'node:fs'
import { basename } from 'node:path'

import { errorTextOf } from '../lib/error-reason.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { JSON_FLAG } from '../lib/parse-invocation.constants.ts'
import { jsonOf, textOf } from '../lib/print/print.ts'
import { forbiddenWordRefusal, isOneLine } from '../lib/review-rounds/option-checks.ts'
import { readArguments } from '../lib/review-rounds/round-arguments.ts'
import { SETTINGS_RECORD_LINE_LIMIT } from '../lib/settings-pin/settings-pin.constants.ts'
import { settingsPinOf } from '../lib/settings-pin/settings-pin.ts'
import {
	appendSettingsRecords,
	readPersonalChanges,
	readRepositoryRecords,
	readSettingsRecords,
	repositoryLineOf,
} from '../lib/settings-pin/settings-record.ts'
import { lotFailureExit, lotRefusalExit, lotUsageExit } from '../lib/store/lot-exits.ts'
import { commonFolderOfLotFolder } from '../lib/store/lot-records.ts'
import { readLotTaking } from '../lib/store/record-rules.ts'
import { requiredLotOf } from '../lib/store/resolve-lot.ts'
import { signerRefusalOf } from '../lib/store/signer-rules.ts'
import { underStationLockFor } from '../lib/store/station-lock.ts'
import { STORE_REFUSAL } from '../lib/store/store.constants.ts'
import {
	SETTINGS_ANSWER_SCHEMA,
	SETTINGS_FLAGS,
	SETTINGS_LINES,
	SETTINGS_LOCK_VERB,
	SETTINGS_NO_POLICY,
	SETTINGS_TAKES,
	SETTINGS_VALUE_OPTIONS,
	SETTINGS_VERB,
} from './lot-settings.constants.ts'

import type { LotSettings } from '../factory/json-schema/generated/lot-settings.schema.generated.ts'
import type { CommandResult } from '../lib/command-result.types.ts'
import type { PersonalChange, RepositoryRecord } from '../lib/settings-pin/settings-pin.types.ts'
import type { RepinParams, SettingsRequest } from './lot-settings.types.ts'

/** `lot settings` on its words (after the verb). */
export function runLotSettings(params: {
	cwd: string
	argv: string[]
	now: Date | undefined
}): CommandResult {
	const { cwd, argv } = params
	const request = requestOf({ argv })
	if (request === undefined)
		return lotUsageExit({ reason: SETTINGS_LINES.usage, json: argv.includes(JSON_FLAG) })
	const json = request.kind === 'read' && request.json
	const mode = request.kind === 'read' ? 'read' : 'write'
	const required = requiredLotOf({ argument: request.id, cwd, mode })
	if ('exitCode' in required) return lotRefusalExit({ lines: required.lines, json })
	const lotFolder = required.lot
	if (request.kind === 'read') return recordsAnswerOf({ lotFolder, json })
	const refusal =
		signerRefusalOf({
			form: 'settings.repin',
			verb: SETTINGS_VERB,
			by: request.by,
			cwd,
			lotFolder,
		}) ??
		forbiddenWordRefusal({
			root: commonFolderOfLotFolder(lotFolder),
			verb: SETTINGS_VERB,
			options: [{ option: '--reason', text: request.reason }],
		})
	if (refusal !== undefined) return lotRefusalExit({ lines: [refusal], json })
	return lockedRepin({ request, lotFolder, now: params.now ?? new Date() })
}

/** The request the words make; undefined for a usage fault. */
function requestOf(params: { argv: string[] }): SettingsRequest | undefined {
	const read = readArguments({
		argv: params.argv,
		valueOptions: SETTINGS_VALUE_OPTIONS,
		flags: SETTINGS_FLAGS,
	})
	if (typeof read === 'string' || read.words.length !== 1) return undefined
	const [id] = read.words
	const by = read.values.get('by')
	const reason = read.values.get('reason')
	const json = read.flags.has('json')
	if (!read.flags.has('repin'))
		return by === undefined && reason === undefined ? { kind: 'read', id, json } : undefined
	if (json || !isOneLine(by) || !isOneLine(reason)) return undefined
	return { kind: 'repin', id, by, reason }
}

/** The records of a lot: the repository half by its hashes, each personal record by changed or not. */
function recordsAnswerOf(params: { lotFolder: string; json: boolean }): CommandResult {
	const { lotFolder, json } = params
	const lot = basename(lotFolder)
	function refusedWith(problem: string): CommandResult {
		const line = fillMessage({ template: SETTINGS_LINES.read, values: { problem } })
		return lotRefusalExit({ lines: [line], json })
	}
	const repository = readRepositoryRecords({ lotFolder })
	if ('refused' in repository) return refusedWith(repository.refused)
	const personal = readPersonalChanges({
		commonFolder: commonFolderOfLotFolder(lotFolder),
		lot,
	})
	if ('refused' in personal) return refusedWith(personal.refused)
	const answer: LotSettings = {
		schema: SETTINGS_ANSWER_SCHEMA,
		lot,
		repository: repository.records,
		personal: personal.changes,
		personalUnreadable: personal.unreadable,
	}
	if (json) return { exitCode: 0, output: jsonOf(answer, 2) }
	const count = String(personal.unreadable)
	const unread =
		personal.unreadable === 0
			? []
			: [fillMessage({ template: SETTINGS_LINES.unreadablePersonal, values: { count } })]
	const lines = [
		fillMessage({ template: SETTINGS_LINES.title, values: { lot } }),
		...repository.records.map(repositoryTextOf),
		...personal.changes.map(personalTextOf),
		...unread,
	]
	return { exitCode: 0, output: textOf(lines) }
}

function repositoryTextOf(record: RepositoryRecord): string {
	const { at, op, code, profiles, policy } = record
	const signed =
		record.op === 'repin'
			? fillMessage({
					template: SETTINGS_LINES.signed,
					values: { by: record.by, reason: record.reason },
				})
			: ''
	const values = {
		at,
		op,
		run: runTextOf(record.op === 'run' ? record.run : undefined),
		code,
		profiles,
		policy: policy ?? SETTINGS_NO_POLICY,
		signed,
	}
	return fillMessage({ template: SETTINGS_LINES.repository, values })
}

function personalTextOf(record: PersonalChange): string {
	const { at, op, run, changed } = record
	const change = changed ? SETTINGS_LINES.changed : SETTINGS_LINES.same
	const values = { at, op, run: runTextOf(run), change }
	return fillMessage({ template: SETTINGS_LINES.personal, values })
}

function runTextOf(run: string | undefined): string {
	return run === undefined ? '' : fillMessage({ template: SETTINGS_LINES.run, values: { run } })
}

/** The re-pin under the station lock, so no station start reads the records between its read and its append. */
function lockedRepin(params: RepinParams): CommandResult {
	const { lotFolder } = params
	function writeFailed(error: unknown): CommandResult {
		const values = { lot: basename(lotFolder), message: errorTextOf(error) }
		const line = fillMessage({ template: SETTINGS_LINES.writeFailed, values })
		return lotFailureExit({ lines: [line], json: false })
	}
	try {
		const held = underStationLockFor({
			lotFolder,
			verb: SETTINGS_LOCK_VERB,
			work: function readAndAppend() {
				return repinRecords(params)
			},
		})
		if ('refused' in held) return lotFailureExit({ lines: [held.refused], json: false })
		if ('failed' in held) return writeFailed(held.failed)
		return held.value
	} catch (error) {
		if ((error as Error).name === STORE_REFUSAL)
			return lotRefusalExit({ lines: [errorTextOf(error)], json: false })
		return writeFailed(error)
	}
}

/** The lot, its settings and its records read, then the `repin` lines appended; a refusal appends nothing. */
function repinRecords(params: RepinParams): CommandResult {
	const { request, lotFolder, now } = params
	const { input } = readLotTaking({ lotFolder, takes: SETTINGS_TAKES })
	const { name: lot, worktree, simulated } = input.identity
	function refusedWith(args: { template: string; problem: string }): CommandResult {
		const values = { lot, problem: args.problem, limit: String(SETTINGS_RECORD_LINE_LIMIT) }
		const line = fillMessage({ template: args.template, values })
		return lotRefusalExit({ lines: [line], json: false })
	}
	if (simulated) return refusedWith({ template: SETTINGS_LINES.simulated, problem: '' })
	if (worktree === null || !existsSync(worktree))
		return refusedWith({ template: SETTINGS_LINES.noWorktree, problem: '' })
	const pin = settingsPinOf({ root: worktree })
	if ('refused' in pin)
		return refusedWith({ template: SETTINGS_LINES.refused, problem: pin.refused })
	// a record with no pin is what a re-pin repairs; a line that does not read is a person's to remove
	const read = readSettingsRecords({ lotFolder })
	if ('refused' in read && read.kind === 'unreadable')
		return refusedWith({ template: SETTINGS_LINES.unreadable, problem: read.refused })
	const { by, reason } = request
	const record = { at: now.toISOString(), entry: { op: 'repin' as const, by, reason }, pin }
	if (repositoryLineOf(record).length > SETTINGS_RECORD_LINE_LIMIT)
		return refusedWith({ template: SETTINGS_LINES.tooLong, problem: '' })
	const commonFolder = commonFolderOfLotFolder(lotFolder)
	appendSettingsRecords({ ...record, lotFolder, lot, commonFolder })
	const line = fillMessage({ template: SETTINGS_LINES.repinned, values: { lot, by } })
	return { exitCode: 0, output: textOf([line]) }
}
