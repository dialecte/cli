/**
 * The rules a `tests.json` is read by, with no file, git or process read: the one rule per field its writers follow
 * (`testsRecordFault`), the verdict of a gate part (`gateVerdictOf`) and the text of its unknown failures. Every
 * reader of the record (the change request, the evidence, `lot review`) judges by these.
 */
import {
	RECORD_CASE_STATUSES,
	RECORD_GATE_MODES,
} from '../change-request/change-request.constants.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { TEST_EVIDENCE_TEXTS } from './test-evidence.constants.ts'
import { GATE_COUNT_FIELDS, PART_STRING_FIELDS } from './tests-record.constants.ts'

import type { TestsRecord, TestsRecordGate } from './tests-record.types.ts'

/**
 * The first field of `record` its writers never write so, by one rule per field: the types the judgement reads and
 * their values (a gate mode, a case status); undefined when every field holds. The gate part first, then the tdd part,
 * then the runs.
 */
export function testsRecordFault(params: { record: TestsRecord }): string | undefined {
	const { gate, tdd, runs } = params.record as { gate?: unknown; tdd?: unknown; runs?: unknown }
	return (
		(gate === undefined ? undefined : gatePartFault(gate)) ??
		(tdd === undefined ? undefined : tddPartFault(tdd)) ??
		(runs === undefined ? undefined : runsFault(runs))
	)
}

/** Whether a gate part fails: an open entry on its ledger. */
export function gateVerdictOf(gate: TestsRecordGate): 'failing' | 'passing' {
	return gate.failures.length > 0 ? 'failing' : 'passing'
}

/** The unknown failures of a gate part, as the refusal names them (a part seeded over a damaged `tests.json`). */
export function unknownFailuresText(gate: TestsRecordGate): string {
	return gate.failures
		.flatMap((failure) => (failure.key === null && 'unknown' in failure ? [failure.unknown] : []))
		.map((why) => fillMessage({ template: TEST_EVIDENCE_TEXTS.unknown, values: { why } }))
		.join(TEST_EVIDENCE_TEXTS.itemSeparator)
}

/** The gate part's first faulty field: its number, then its ledger, then the rest. */
function gatePartFault(gate: unknown): string | undefined {
	if (!isObject(gate)) return 'gate'
	if (!isGateSeq(gate.seq)) return 'seq'
	const failures = gate.failures
	if (!Array.isArray(failures) || !failures.every(isFailureEntry)) return 'failures'
	const holdsUnknown = failures.some((entry) => isObject(entry) && 'unknown' in entry)
	if (gate.mode === null ? !holdsUnknown : !isGateMode(gate.mode)) return 'mode'
	for (const field of PART_STRING_FIELDS) if (typeof gate[field] !== 'string') return field
	for (const field of GATE_COUNT_FIELDS)
		if (gate[field] !== undefined && !isCounts(gate[field])) return field
	return undefined
}

/** The tdd part's first faulty field. */
function tddPartFault(tdd: unknown): string | undefined {
	if (!isObject(tdd)) return 'tdd'
	if (isObject(tdd.counts) && Object.keys(tdd.counts).some((status) => !isCaseStatus(status)))
		return 'status'
	for (const field of PART_STRING_FIELDS) if (typeof tdd[field] !== 'string') return field
	if (!Array.isArray(tdd.cases)) return 'cases'
	for (const testCase of tdd.cases) {
		if (
			!isObject(testCase) ||
			typeof testCase.file !== 'string' ||
			typeof testCase.name !== 'string'
		)
			return 'cases'
		if (!isCaseStatus(testCase.status)) return 'status'
	}
	return undefined
}

/** `runs` when it is no list of run entries. */
function runsFault(runs: unknown): string | undefined {
	return Array.isArray(runs) && runs.every(isRunEntry) ? undefined : 'runs'
}

/** An entry of a gate run that did not pass (`GateRunEntry`), numbered. */
function isRunEntry(entry: unknown): boolean {
	if (!isObject(entry) || !isGateSeq(entry.seq)) return false
	const named =
		typeof entry.package === 'string' &&
		typeof entry.stateHash === 'string' &&
		typeof entry.at === 'string' &&
		typeof entry.head === 'string' &&
		(entry.kind === 'fast' || entry.kind === 'full')
	if (!named) return false
	if (entry.state === 'failed') return typeof entry.step === 'string'
	return (
		entry.state === 'unfinished' &&
		(entry.leftOut === undefined || typeof entry.leftOut === 'string')
	)
}

/** An entry of the ledger as `foldGateRecords` writes it: named, nameless or unknown, each numbered. */
function isFailureEntry(entry: unknown): boolean {
	if (!isObject(entry) || !isGateSeq(entry.seq)) return false
	if (entry.key === null && 'unknown' in entry)
		return typeof entry.unknown === 'string' && typeof entry.at === 'string'
	const run =
		isGateMode(entry.mode) &&
		typeof entry.head === 'string' &&
		typeof entry.stateHash === 'string' &&
		typeof entry.at === 'string'
	if (!run) return false
	if (typeof entry.key === 'string') return isStringList(entry.cases)
	return (
		entry.key === null &&
		isStringList(entry.ranFiles) &&
		(entry.failed === null || typeof entry.failed === 'number')
	)
}

/** A number of the gate sequence as the part holds it: a non-negative integer (0 before any run). */
function isGateSeq(value: unknown): boolean {
	return Number.isInteger(value) && (value as number) >= 0
}

function isGateMode(value: unknown): boolean {
	return (RECORD_GATE_MODES as readonly unknown[]).includes(value)
}

function isCaseStatus(value: unknown): boolean {
	return (RECORD_CASE_STATUSES as readonly unknown[]).includes(value)
}

function isCounts(value: unknown): boolean {
	return isObject(value) && Object.values(value).every((count) => typeof count === 'number')
}

function isStringList(value: unknown): boolean {
	return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

export function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value)
}
