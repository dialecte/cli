/**
 * The one test writer of a lot's `tests.json`: the file's text stamped with the current schema, a gate part and
 * its entries stamped with `seq: 0`, before every number a counter gives, so a hand-written file is folded over by any
 * real run. A schema bump touches these helpers only.
 */
import { TESTS_RECORD_SCHEMA } from '../src/lib/tdd/tests-record.constants.ts'

import type {
	NamedTestFailure,
	NamelessTestFailure,
	TestFailure,
	TestsRecord,
	TestsRecordGate,
	UnknownTestFailure,
} from '../src/lib/tdd/tests-record.types.ts'

/** A `tests.json` record holding `parts`, stamped with the current schema. */
export function testsRecordOf(parts: Omit<TestsRecord, 'schema'>): TestsRecord {
	return { schema: TESTS_RECORD_SCHEMA, ...parts }
}

/** The text of a `tests.json` holding `parts`, stamped with the current schema, as the writer writes it. */
export function testsFileText(parts: Omit<TestsRecord, 'schema'>): string {
	return `${JSON.stringify(testsRecordOf(parts), null, 2)}\n`
}

/** A gate part: `seq` 0 and no open entry unless given. */
export function gatePartOf(
	overrides: Omit<TestsRecordGate, 'seq' | 'failures'> &
		Partial<Pick<TestsRecordGate, 'seq' | 'failures'>>,
): TestsRecordGate {
	return { seq: 0, failures: [], ...overrides }
}

/** An entry of the ledger (named, nameless or unknown), its run numbered 0 unless `seq` is given. */
export function failureRunOf(
	overrides: Omit<NamedTestFailure, 'seq'> & { seq?: number },
): NamedTestFailure
export function failureRunOf(
	overrides: Omit<NamelessTestFailure, 'seq'> & { seq?: number },
): NamelessTestFailure
export function failureRunOf(
	overrides: Omit<UnknownTestFailure, 'seq'> & { seq?: number },
): UnknownTestFailure
export function failureRunOf(
	overrides:
		| (Omit<NamedTestFailure, 'seq'> & { seq?: number })
		| (Omit<NamelessTestFailure, 'seq'> & { seq?: number })
		| (Omit<UnknownTestFailure, 'seq'> & { seq?: number }),
): TestFailure
export function failureRunOf(
	overrides:
		| (Omit<NamedTestFailure, 'seq'> & { seq?: number })
		| (Omit<NamelessTestFailure, 'seq'> & { seq?: number })
		| (Omit<UnknownTestFailure, 'seq'> & { seq?: number }),
): TestFailure {
	return { seq: 0, ...overrides } as TestFailure
}
