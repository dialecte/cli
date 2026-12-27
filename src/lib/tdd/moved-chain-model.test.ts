/**
 * The one chain model (D5 Q1, Q2): a walk starts from a concrete case and carries its project, a written case is read
 * over the one `known` list, a bracket word is a project only when a known case runs in it, and the equality of two
 * cases is the one of `sameChainCase`.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { CASE_A, CASE_B, CASE_C } from '../../../test/accept-chain.constants.ts'
import { PERSON } from '../../../test/accept-standing-fixtures.constants.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { appendAcceptLine, fileHashOf, readAcceptLines } from './accept-evidence.ts'
import { confirmAcceptances } from './lot-declaration.ts'
import { chainReadingOf, chainStartsOf, movedChainOf, movedSourcesOf } from './moved-chain.ts'
import { caseHashOfBody } from './select-cases.ts'

import { describe, expect, it } from 'vitest'

import type { DeclaredCaseEntry, LotMovedEntry, TestCaseId } from './tdd.types.ts'

const A_TO_B: LotMovedEntry = {
	from: 'src/a.test.ts::D > one',
	to: 'src/b.test.ts::D > two',
	reason: 'renamed',
}
const B_TO_C: LotMovedEntry = {
	from: 'src/b.test.ts::D > two',
	to: 'src/c.test.ts::D > three',
	reason: 'renamed again',
}

/** `testCase` run in `project`. */
function inProject(params: { testCase: TestCaseId; project: string }): TestCaseId {
	return { ...params.testCase, project: params.project }
}

const A_UNIT = inProject({ testCase: CASE_A, project: 'unit' })
const B_UNIT = inProject({ testCase: CASE_B, project: 'unit' })
const B_NODE = inProject({ testCase: CASE_B, project: 'node' })
const C_UNIT = inProject({ testCase: CASE_C, project: 'unit' })

describe('movedChainOf, forward', () => {
	it('from A, entries A->B and B->C, B in no ledger → the targets are [C]', () => {
		expect(
			movedChainOf({
				entries: [A_TO_B, B_TO_C],
				from: CASE_A,
				known: [CASE_A, CASE_C],
				inChange: [CASE_C],
			}).targets,
		).toEqual([CASE_C])
	})

	it('from A [unit], entries written without a suffix → the final target is C [unit]', () => {
		expect(
			movedChainOf({
				entries: [A_TO_B, B_TO_C],
				from: A_UNIT,
				known: [A_UNIT, C_UNIT],
				inChange: [C_UNIT],
			}).targets,
		).toEqual([C_UNIT])
	})

	it('from A [unit], a hop leaving B [node] → that hop is not followed, the walk ends at B [unit]', () => {
		const nodeHop: LotMovedEntry = { ...B_TO_C, from: 'src/b.test.ts::D > two [node]' }

		expect(
			movedChainOf({
				entries: [A_TO_B, nodeHop],
				from: A_UNIT,
				known: [A_UNIT, B_NODE, C_UNIT],
				inChange: [C_UNIT],
			}).targets,
		).toEqual([B_UNIT])
	})

	it('from A [unit], the change holds B [node] and C [unit] → the walk passes B (its project differs) and reaches [C [unit]]', () => {
		expect(
			movedChainOf({
				entries: [A_TO_B, B_TO_C],
				from: A_UNIT,
				known: [A_UNIT, B_NODE, C_UNIT],
				inChange: [B_NODE, C_UNIT],
			}).targets,
		).toEqual([C_UNIT])
	})
})

describe('movedChainOf, backward', () => {
	it('from C, entries A->B and B->C, B in no ledger → the sources are B then A, `from` left out', () => {
		expect(
			movedChainOf({
				entries: [A_TO_B, B_TO_C],
				from: CASE_C,
				known: [CASE_A, CASE_C],
				inChange: [CASE_C],
			}).sources,
		).toEqual([CASE_B, CASE_A])
	})
})

describe('chainReadingOf', () => {
	const PARSES_TITLE: TestCaseId = { file: 'src/p.test.ts', name: 'parses [unit]', project: '' }
	const RUNS_IN_UNIT: TestCaseId = { file: 'src/q.test.ts', name: 'other', project: 'unit' }

	it('a known title `parses [unit]` held by a case of project `` → read as that case, not as `parses` in unit', () => {
		expect(
			chainReadingOf({
				written: 'src/p.test.ts::parses [unit]',
				known: [PARSES_TITLE, RUNS_IN_UNIT],
			}),
		).toEqual(PARSES_TITLE)
	})

	it("an entry with a curly quote and a ledger case with a straight quote → read in the ledger case's spelling", () => {
		const straight: TestCaseId = { file: 'src/a.test.ts', name: "D > it's here", project: '' }

		expect(
			chainReadingOf({ written: 'src/a.test.ts::D > it\u2019s here', known: [straight] }),
		).toEqual(straight)
	})
})

describe('movedSourcesOf, a bracket word that is no project', () => {
	it('a middle hop `B [x]` no ledger holds, no known case running in project x → the sources of C are `B [x]` then A', () => {
		const intoB: LotMovedEntry = { ...A_TO_B, to: 'src/b.test.ts::D > two [x]' }
		const outOfB: LotMovedEntry = { ...B_TO_C, from: 'src/b.test.ts::D > two [x]' }

		const sources = movedSourcesOf({
			entries: [intoB, outOfB],
			target: CASE_C,
			known: [CASE_A, CASE_C],
		})

		expect(sources.map(({ from }) => from)).toEqual([
			{ file: 'src/b.test.ts', name: 'D > two [x]', project: '' },
			CASE_A,
		])
	})
})

describe('chainStartsOf, an unsuffixed hop whose case never ran', () => {
	it('`A [unit]` red, B never run, `C [unit]`, entries A->B and B->C unsuffixed → B->C starts at `B [unit]` and its sources include `A [unit]`', () => {
		const known = [A_UNIT, C_UNIT]
		const entries = [A_TO_B, B_TO_C]

		expect({
			starts: chainStartsOf({ entries, written: B_TO_C.from, known }),
			sources: chainStartsOf({ entries, written: B_TO_C.from, known }).flatMap(
				(from) => movedChainOf({ entries, from, known, inChange: [C_UNIT] }).sources,
			),
		}).toEqual({ starts: [B_UNIT], sources: [A_UNIT] })
	})
})

describe('chainStartsOf, an unsuffixed from known in two projects', () => {
	it('A known in projects unit and node, the written from unsuffixed → two starts, one per project', () => {
		expect(
			chainStartsOf({
				entries: [A_TO_B],
				written: A_TO_B.from,
				known: [A_UNIT, inProject({ testCase: CASE_A, project: 'node' })],
			})
				.map(({ project }) => project)
				.sort(),
		).toEqual(['node', 'unit'])
	})
})

describe('confirmAcceptances, a carried accept of a title ending in a bracket word', () => {
	it('an accepted case titled `parses [x]` moved to another file → the confirmed line is at the source name, so the accept reads verified', () => {
		const call = "it('parses [x]', () => { expect(1 + 1).toBe(2) })"
		const source: TestCaseId = { file: 'src/a.test.ts', name: 'parses [x]', project: '' }
		const target: TestCaseId = { file: 'src/c.test.ts', name: 'parses [x]', project: '' }
		const sourceLabel = 'src/a.test.ts::parses [x]'
		const targetLabel = 'src/c.test.ts::parses [x]'
		const root = temporaryFolder('dialecte-chain-confirm-')
		mkdirSync(join(root, 'src'))
		writeFileSync(join(root, 'src/c.test.ts'), `${call}\n// split from a\n`)
		const lotFolder = temporaryFolder('dialecte-chain-confirm-store-')
		const acceptedHash = caseHashOfBody({ name: source.name, body: call })
		appendAcceptLine({
			lotFolder,
			line: {
				kind: 'accept',
				package: '',
				case: sourceLabel,
				caseHash: acceptedHash,
				fileHash: 'f'.repeat(64),
				evidence: 'person',
				reason: 'proven by hand',
				at: '2026-12-20T00:00:00.000Z',
				by: PERSON,
			},
		})
		const carried: DeclaredCaseEntry = {
			case: targetLabel,
			reason: 'proven by hand',
			evidence: `person ${PERSON}`,
			carriedFrom: sourceLabel,
		}

		confirmAcceptances({
			root,
			lotFolder,
			acceptances: [carried],
			current: new Map([
				[
					targetLabel,
					{
						testCase: target,
						current: { caseHash: caseHashOfBody({ name: target.name, body: call }) },
					},
				],
			]),
			bodyOf: (testCase) => (testCase.file === target.file ? call : undefined),
			known: [target],
			now: new Date('2026-12-21T00:00:00.000Z'),
		})

		expect(
			readAcceptLines({ lotFolder, package: '' })
				.filter((line) => line.kind === 'confirmed')
				.map((line) => ({
					case: line.case,
					caseHash: line.caseHash,
					fileHash: line.fileHash,
				})),
		).toEqual([
			{
				case: sourceLabel,
				caseHash: acceptedHash,
				fileHash: fileHashOf({ root, file: target.file }),
			},
		])
	})
})
