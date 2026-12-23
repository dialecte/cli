/**
 * A `tests.json` an older cli wrote (schema 1) read as its own version: the record as schema 2, its gate part and each
 * entry of its ledger numbered before the gate sequence in the read view, every field kept; a gate part written before
 * the ledger gets its ledger by the rule that cli read it with. Its first write places the part at the sequence's
 * counter (`gatePartPlacedAt`). No file, git or process read; the schema-2 judge judges the result.
 */
import { isObject } from './tests-record-rules.ts'
import { SCHEMA_1_GATE_SEQ, TESTS_RECORD_SCHEMA } from './tests-record.constants.ts'

import type { TestsRecordGate } from './tests-record.types.ts'

/** The schema-1 record `parsed` as schema 2; a part or entry of a shape no writer writes is carried as it is. */
export function upgradedFromSchema1(parsed: Record<string, unknown>): Record<string, unknown> {
	const { gate } = parsed
	return {
		...parsed,
		schema: TESTS_RECORD_SCHEMA,
		...(isObject(gate) && { gate: upgradedGatePart(gate) }),
	}
}

/** The gate part numbered before the sequence, its ledger's entries too, or the ledger a pre-ledger part stands for. */
function upgradedGatePart(gate: Record<string, unknown>): Record<string, unknown> {
	return { ...gate, seq: SCHEMA_1_GATE_SEQ, failures: ledgerOf(gate) }
}

/** The part's ledger, each entry numbered before the sequence; a pre-ledger part's by its counts; a broken one as it is. */
function ledgerOf(gate: Record<string, unknown>): unknown {
	const { failures } = gate
	if (!('failures' in gate)) return preLedgerFailures(gate)
	if (!Array.isArray(failures)) return failures
	return failures.map((entry) => numberedAt({ entry, seq: SCHEMA_1_GATE_SEQ }))
}

/**
 * An unsequenced gate part placed in the sequence where it is first written: the part and each entry of its ledger
 * numbered `seq`, the sequence's counter, so no record already numbered answers it; only a later run clears an entry.
 */
export function gatePartPlacedAt(params: { gate: TestsRecordGate; seq: number }): TestsRecordGate {
	const { gate, seq } = params
	return {
		...gate,
		seq,
		failures: gate.failures.map((entry) => numberedAt({ entry, seq })),
	}
}

/** A ledger entry numbered `seq`; an entry of no shape a writer writes is carried as it is. */
function numberedAt<Entry>(params: { entry: Entry; seq: number }): Entry {
	const { entry, seq } = params
	return isObject(entry) ? { ...entry, seq } : entry
}

/**
 * The ledger of a gate part written before the ledger: a failed test or test file on its counts is one nameless entry
 * of its own run (no key ran, its failed test count, or none when no test is counted failed), else no entry.
 */
function preLedgerFailures(gate: Record<string, unknown>): unknown[] {
	const failedTests = failedOf(gate.tests)
	if (failedTests === 0 && failedOf(gate.testFiles) === 0) return []
	return [
		{
			key: null,
			mode: gate.mode,
			head: gate.head,
			stateHash: gate.stateHash,
			at: gate.at,
			seq: SCHEMA_1_GATE_SEQ,
			ranFiles: [],
			failed: failedTests > 0 ? failedTests : null,
		},
	]
}

/** The failed count of a counts object; 0 without one. */
function failedOf(counts: unknown): number {
	return isObject(counts) && typeof counts.failed === 'number' ? counts.failed : 0
}
