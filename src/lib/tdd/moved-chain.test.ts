import { findMovedFroms } from './lot-declaration.ts'
import { movedSourcesOf } from './moved-chain.ts'

import { describe, expect, it } from 'vitest'

import type { LotMovedEntry, TestCaseId } from './tdd.types.ts'

const CASE_A: TestCaseId = { file: 'src/a.test.ts', name: 'D > one', project: '' }
const CASE_B: TestCaseId = { file: 'src/b.test.ts', name: 'D > two', project: '' }
const CASE_C: TestCaseId = { file: 'src/c.test.ts', name: 'D > three', project: '' }
const KNOWN = [CASE_A, CASE_B, CASE_C]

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
const B_TO_A: LotMovedEntry = {
	from: 'src/b.test.ts::D > two',
	to: 'src/a.test.ts::D > one',
	reason: 'renamed back',
}

describe('findMovedFroms', () => {
	it('A->B and B->C → the sources of C are B then A, each with its own name', () => {
		expect(findMovedFroms({ entries: [A_TO_B, B_TO_C], testCase: CASE_C, known: KNOWN })).toEqual([
			{ entry: B_TO_C, from: CASE_B },
			{ entry: A_TO_B, from: CASE_A },
		])
	})
})

describe('movedSourcesOf', () => {
	it('A->B and B->A → each source once, the walk ends', () => {
		expect(movedSourcesOf({ entries: [A_TO_B, B_TO_A], target: CASE_B, known: KNOWN })).toEqual([
			{ entry: A_TO_B, from: CASE_A },
		])
	})
})
