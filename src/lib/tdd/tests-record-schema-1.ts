/**
 * A `tests.json` an older cli wrote (schema 1) read as its own version: the record as schema 2, its gate part and each
 * entry of its ledger numbered before the gate sequence, every field kept; a gate part written before the ledger gets
 * its ledger by the rule that cli read it with. No file, git or process read; the schema-2 judge judges the result.
 */
import { isObject } from './tests-record-rules.ts'
import { SCHEMA_1_GATE_SEQ, TESTS_RECORD_SCHEMA } from './tests-record.constants.ts'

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
	const { failures } = gate
	return {
		...gate,
		seq: SCHEMA_1_GATE_SEQ,
		failures: !('failures' in gate)
			? preLedgerFailures(gate)
			: Array.isArray(failures)
				? failures.map(numberedEntry)
				: failures,
	}
}

/** An entry of a schema-1 ledger, numbered before the sequence. */
function numberedEntry(entry: unknown): unknown {
	return isObject(entry) ? { ...entry, seq: SCHEMA_1_GATE_SEQ } : entry
}

/**
 * The ledger of a gate part written before the ledger: a failed test or test file on its counts is one nameless entry
 * of its own run (no key ran, its failed count or none), else no entry.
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
