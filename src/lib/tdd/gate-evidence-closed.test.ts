/**
 * `gateEvidenceRefusalOf` fails closed: a gate config that does not validate or that no list can fold, a `tests.json`,
 * step source or head tree that cannot be read, and no step source at all, each refuse naming the read (a code or a
 * kind, never the message) and a route.
 */
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { findingOf } from '../../../test/gate-config-finding.ts'
import { createScratchRepository, temporaryFolder } from '../../../test/scratch-repository.ts'
import { GATE_NOT_AN_OBJECT } from '../gate/gate-config.constants.ts'
import { DIALECTE_JSON_PROBLEMS, INVALID_DIALECTE_JSON } from '../gate/step-source.constants.ts'
import { readStepSource } from '../gate/step-source.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import {
	CONFIG_FILES,
	GATE_EVIDENCE_READS,
	GATE_EVIDENCE_TEXTS,
} from './gate-evidence.constants.ts'
import { gateEvidenceRefusalOf } from './gate-evidence.ts'
import { TESTS_RECORD_SCHEMA } from './tests-record.constants.ts'

import { describe, expect, it } from 'vitest'

import type { PackageJson } from '../package-json.types.ts'
import type { TestsRecordGate } from './tests-record.types.ts'

const LOT = 'lot-x'
const OTHER_TREE = '2'.repeat(64)
const HYGIENE = [{ name: 'check', run: 'npm run check' }]
const VALID_PACKAGE: PackageJson = {
	name: 'scratch',
	devDependencies: { vitest: '^4.1.8' },
	scripts: { check: 'true', 'test:changed': 'vitest run --changed' },
}
const NO_COUNTING_PACKAGE: PackageJson = {
	...VALID_PACKAGE,
	dialecte: { gate: { fast: HYGIENE, full: HYGIENE, release: HYGIENE } },
}
const INVALID_SKIP_PACKAGE: PackageJson = {
	...VALID_PACKAGE,
	dialecte: { gate: { skip: { nowhere: 'no such step' } } },
}
const STALE_PART: TestsRecordGate = {
	mode: 'fast',
	at: '2026-12-01T10:00:00.000Z',
	head: 'a'.repeat(40),
	stateHash: OTHER_TREE,
	failures: [],
	tests: { passed: 4, failed: 0, skipped: 0, total: 4 },
}

/** A scratch worktree holding `files` and a lot folder whose `tests.json` holds `tests` (a record without a part when left out). */
function sceneOf(params: { files: Record<string, string>; tests?: string }) {
	const worktree = createScratchRepository(params.files)
	const lotFolder = temporaryFolder('dialecte-gate-closed-lot-')
	writeFileSync(
		join(lotFolder, STORE_FILES.tests),
		params.tests ?? JSON.stringify({ schema: TESTS_RECORD_SCHEMA }),
	)
	return { worktree, lotFolder }
}

/** The files of a worktree whose `package.json` is `packageJson`. */
function packageFiles(packageJson: PackageJson): Record<string, string> {
	return { 'package.json': `${JSON.stringify(packageJson)}\n` }
}

/** A tests record holding the gate part `gate`. */
function recordWith(gate: TestsRecordGate): string {
	return JSON.stringify({ schema: TESTS_RECORD_SCHEMA, gate })
}

/** The refusal of a config that does not validate, routed to `file`. */
function configRefusal(params: { worktree: string; finding: string; file: string }): string {
	const { worktree, finding, file } = params
	return `${fillMessage({ template: GATE_EVIDENCE_TEXTS.configInvalid, values: { worktree, finding } })}${fillMessage({ template: GATE_EVIDENCE_TEXTS.configRoute, values: { file, lot: LOT } })}`
}

/** The refusal of a config no list of which can record the tests, routed to `file`. */
function noFoldRefusal(params: { worktree: string; file: string }): string {
	const { worktree, file } = params
	return `${fillMessage({ template: GATE_EVIDENCE_TEXTS.noFold, values: { worktree } })}${fillMessage({ template: GATE_EVIDENCE_TEXTS.noFoldRoute, values: { file, lot: LOT } })}`
}

/** The refusal of a failed read, naming it and its `code`, with the route `route`. */
function readFailedRefusal(params: {
	worktree: string
	read: string
	code: string
	route: 'testsRoute' | 'headTreeRoute' | 'stepSourceRoute'
}): string {
	const { worktree, read, code, route } = params
	return `${fillMessage({ template: GATE_EVIDENCE_TEXTS.readFailed, values: { read, code } })}${fillMessage({ template: GATE_EVIDENCE_TEXTS[route], values: { worktree, lot: LOT } })}`
}

/** The refusal the step source gives for a worktree that holds none usable: its own text, the gate of dialecte.json to fix. */
function stepSourceRefusal(worktree: string): string {
	const source = readStepSource(worktree)
	return configRefusal({
		worktree,
		finding: 'refusal' in source ? source.refusal : 'the step source reads',
		file: CONFIG_FILES['dialecte.json'],
	})
}

const ROWS: {
	label: string
	files: Record<string, string>
	tests?: string
	prepare?: (worktree: string) => void
	expected: (worktree: string) => string
}[] = [
	{
		label:
			'F-1 a package.json gate config that does not validate → configInvalid with the validator finding',
		files: packageFiles(INVALID_SKIP_PACKAGE),
		expected: (worktree) =>
			configRefusal({
				worktree,
				finding: findingOf(INVALID_SKIP_PACKAGE),
				file: CONFIG_FILES['package.json'],
			}),
	},
	{
		label:
			'F-2 no list holds a counting step, a stale part on record → noFold, route to the package.json',
		files: { ...packageFiles(NO_COUNTING_PACKAGE), 'src/a.test.ts': 'export {}\n' },
		tests: recordWith(STALE_PART),
		expected: (worktree) => noFoldRefusal({ worktree, file: CONFIG_FILES['package.json'] }),
	},
	{
		label:
			'F-2c no list holds a counting step, no part on record → noFold, route to the package.json',
		files: packageFiles(NO_COUNTING_PACKAGE),
		expected: (worktree) => noFoldRefusal({ worktree, file: CONFIG_FILES['package.json'] }),
	},
	{
		label:
			'F-2b a dialecte.json whose lists hold no counting step → noFold, route to the gate of dialecte.json',
		files: { 'dialecte.json': JSON.stringify({ gate: { fast: HYGIENE, full: HYGIENE } }) },
		expected: (worktree) => noFoldRefusal({ worktree, file: CONFIG_FILES['dialecte.json'] }),
	},
	{
		label: 'F-3 an invalid dialecte.json and no package.json → configInvalid with the refusal text',
		files: { 'dialecte.json': JSON.stringify({ schema: 2 }) },
		expected: (worktree) =>
			configRefusal({
				worktree,
				finding: fillMessage({
					template: INVALID_DIALECTE_JSON,
					values: { problem: DIALECTE_JSON_PROBLEMS.schema },
				}),
				file: CONFIG_FILES['dialecte.json'],
			}),
	},
	{
		label:
			'F-4 a tests.json that does not parse → readFailed (tests.json, unreadable) and the tests route',
		files: packageFiles(VALID_PACKAGE),
		tests: 'not json',
		expected: (worktree) =>
			readFailedRefusal({
				worktree,
				read: GATE_EVIDENCE_READS.testsRecord,
				code: 'unreadable',
				route: 'testsRoute',
			}),
	},
	{
		label:
			'F-5 a part on record and a worktree without its .git → readFailed (the head tree, Error) and the head tree route',
		files: packageFiles(VALID_PACKAGE),
		tests: recordWith(STALE_PART),
		prepare: (worktree) => rmSync(join(worktree, '.git'), { recursive: true, force: true }),
		expected: (worktree) =>
			readFailedRefusal({
				worktree,
				read: GATE_EVIDENCE_READS.headTree,
				code: 'Error',
				route: 'headTreeRoute',
			}),
	},
	{
		label:
			'F-6 a dialecte.gate that is null → configInvalid naming that it is no object, routed to the package.json',
		files: packageFiles({ ...VALID_PACKAGE, dialecte: { gate: null } } as unknown as PackageJson),
		expected: (worktree) =>
			configRefusal({
				worktree,
				finding: GATE_NOT_AN_OBJECT,
				file: CONFIG_FILES['package.json'],
			}),
	},
	{
		label:
			'F-7 a package.json that does not parse → readFailed (the gate step source, SyntaxError) and the step source route',
		files: { 'package.json': 'not json' },
		expected: (worktree) =>
			readFailedRefusal({
				worktree,
				read: GATE_EVIDENCE_READS.stepSource,
				code: 'SyntaxError',
				route: 'stepSourceRoute',
			}),
	},
	{
		label:
			'F-8 no package.json, no dialecte.json, nothing to infer from → configInvalid with the step source refusal',
		files: {},
		expected: stepSourceRefusal,
	},
]

describe('gateEvidenceRefusalOf fails closed', () => {
	it.each(ROWS)('$label', ({ files, tests, prepare, expected }) => {
		const { worktree, lotFolder } = sceneOf({ files, tests })
		prepare?.(worktree)

		const refusal = gateEvidenceRefusalOf({ lotFolder, worktree, lot: LOT })

		expect(refusal).toBe(expected(worktree))
	})
})
