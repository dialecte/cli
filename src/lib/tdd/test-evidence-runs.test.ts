/** What the lot's tests record says of the gate runs that did not pass (`runs`). */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { createScratchRepository, git, temporaryFolder } from '../../../test/scratch-repository.ts'
import { gatePartOf, testsFileText, testsRecordOf } from '../../../test/tests-record-file.ts'
import { hashStateTree } from '../gate-records/state-hash.ts'
import { STORE_FILES } from '../store/store.constants.ts'
import { testEvidenceFrom, testEvidenceRefusalOf } from './test-evidence.ts'
import { testsRecordFault } from './tests-record-rules.ts'

import { describe, expect, it } from 'vitest'

import type { GateRunEntry, GateRunKey, GateRunState } from './gate-runs.types.ts'
import type { TestsRecord } from './tests-record.types.ts'

const HEAD = 'a'.repeat(40)
const TREE_A = '1'.repeat(64)
const TREE_B = '2'.repeat(64)

/** An entry of a run, numbered 1. */
function entry(params: GateRunKey & GateRunState): GateRunEntry {
	return { ...params, seq: 1, at: 'T1', head: HEAD }
}

/** The refusal of a lot whose record holds `run` and, when given, `tdd`, on the committed tree of `root`. */
function refusalOf(params: {
	root: string
	run: GateRunKey & GateRunState
	tdd?: TestsRecord['tdd']
}): string | undefined {
	const { root, run, tdd } = params
	const lotFolder = temporaryFolder('dialecte-evidence-runs-lot-')
	writeFileSync(
		join(lotFolder, STORE_FILES.tests),
		testsFileText({ ...(tdd !== undefined && { tdd }), runs: [entry(run)] }),
	)
	return testEvidenceRefusalOf({ lotFolder, worktree: root })
}

describe('testEvidenceFrom', () => {
	const FROM_CASES = {
		'`testEvidenceFrom`, red on A, green on B, back on A -> failing on A, and no entry read on B': {
			red: entry({
				package: '',
				stateHash: TREE_A,
				kind: 'full',
				state: 'failed',
				step: 'suite',
			}),
			unfinished: entry({ package: '', stateHash: TREE_A, kind: 'fast', state: 'unfinished' }),
		},
	}

	it.each(Object.entries(FROM_CASES))('%s', (_title, { red, unfinished }) => {
		const record = testsRecordOf({
			gate: gatePartOf({ mode: 'full', at: 'T2', head: HEAD, stateHash: TREE_B }),
			runs: [red, unfinished],
		})
		function evidenceOn(treeHash: string) {
			return testEvidenceFrom({ read: { record }, treeHash, heldFiles: new Set() })
		}

		expect({ onB: evidenceOn(TREE_B), backOnA: evidenceOn(TREE_A) }).toEqual({
			onB: { state: 'passing' },
			backOnA: { state: 'failing', failures: [{ part: 'run', run: red }] },
		})
	})
})

describe('testEvidenceRefusalOf', () => {
	const REFUSAL_CASES = {
		'`testEvidenceRefusalOf`, a failed or unfinished entry -> its own sentence with step, package folder and command, never `holds failing tests`':
			{ packagePath: 'packages/a' },
	}

	it.each(Object.entries(REFUSAL_CASES))('%s', (_title, { packagePath }) => {
		const root = createScratchRepository({ [`${packagePath}/package.json`]: '{}\n' })
		const stateHash = hashStateTree(git({ root, args: ['rev-parse', 'HEAD^{tree}'] }).trim())
		const inPackage = join(root, packagePath)

		const redCase: TestsRecord['tdd'] = {
			at: 'T1',
			head: HEAD,
			stateHash,
			cases: [{ file: 'src/b.test.ts', name: 'c -> d', project: 'node', status: 'red' }],
			counts: { red: 1 },
		}

		expect({
			failed: refusalOf({
				root,
				run: { package: packagePath, stateHash, kind: 'full', state: 'failed', step: 'suite' },
			}),
			unfinished: refusalOf({
				root,
				run: { package: '', stateHash, kind: 'fast', state: 'unfinished' },
			}),
			leftOut: refusalOf({
				root,
				run: { package: '', stateHash, kind: 'fast', state: 'unfinished', leftOut: 'check' },
			}),
			failedAtTop: refusalOf({
				root,
				run: { package: '', stateHash, kind: 'fast', state: 'failed', step: 'suite' },
			}),
			unfinishedInPackage: refusalOf({
				root,
				run: { package: packagePath, stateHash, kind: 'fast', state: 'unfinished' },
			}),
			leftOutInPackage: refusalOf({
				root,
				run: {
					package: packagePath,
					stateHash,
					kind: 'fast',
					state: 'unfinished',
					leftOut: 'check',
				},
			}),
			afterFailingTests: refusalOf({
				root,
				run: { package: '', stateHash, kind: 'fast', state: 'failed', step: 'suite' },
				tdd: redCase,
			}),
		}).toEqual({
			failed: `gate --full in packages/a failed at its suite step on this tree: fix it, then run dialecte gate --full --no-reuse in ${inPackage}`,
			unfinished: `gate --fast is unfinished on this tree: run dialecte gate --fast in ${root} to its end`,
			leftOut: `gate --fast is unfinished on this tree: its check step has no script and no reason: add the script, or the reason in dialecte.gate.skip, then run dialecte gate --fast in ${root}`,
			failedAtTop: `gate --fast failed at its suite step on this tree: fix it, then run dialecte gate --fast --no-reuse in ${root}`,
			unfinishedInPackage: `gate --fast in packages/a is unfinished on this tree: run dialecte gate --fast in ${inPackage} to its end`,
			leftOutInPackage: `gate --fast in packages/a is unfinished on this tree: its check step has no script and no reason: add the script, or the reason in dialecte.gate.skip, then run dialecte gate --fast in ${inPackage}`,
			afterFailingTests: `tests.json holds failing tests: tdd green at aaaaaaaaaaaa, this tree: red failing 1: src/b.test.ts > c -> d [node]: make them pass and run dialecte tdd green in ${root}; gate --fast failed at its suite step on this tree: fix it, then run dialecte gate --fast --no-reuse in ${root}`,
		})
	})
})

describe('testsRecordFault', () => {
	const written = entry({
		package: '',
		stateHash: TREE_A,
		kind: 'full',
		state: 'failed',
		step: 'suite',
	})

	const FAULT_CASES = {
		'`testsRecordFault`, a `runs` entry of a wrong shape -> unreadable, naming `runs`': {
			wrong: {
				'no list': written,
				'no object': ['suite'],
				'a sound entry beside a wrong one': [written, 'suite'],
				'no package': [{ ...written, package: undefined }],
				'a number as the tree': [{ ...written, stateHash: 7 }],
				'an unknown kind': [{ ...written, kind: 'release' }],
				'an unknown state': [{ ...written, state: 'passed' }],
				'a failure with no step': [{ ...written, step: undefined }],
				'a number as the step left out': [{ ...written, state: 'unfinished', leftOut: 7 }],
				'no number in the sequence': [{ ...written, seq: undefined }],
				'no time': [{ ...written, at: undefined }],
				'no head': [{ ...written, head: undefined }],
			},
		},
	}

	it.each(Object.entries(FAULT_CASES))('%s', (_title, { wrong }) => {
		const faults = Object.entries(wrong).map(([shape, runs]) => {
			const record = { ...testsRecordOf({}), runs } as unknown as TestsRecord
			return [shape, testsRecordFault({ record })]
		})

		expect(Object.fromEntries(faults)).toEqual(
			Object.fromEntries(Object.keys(wrong).map((shape) => [shape, 'runs'])),
		)
	})
})
