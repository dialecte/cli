/**
 * `guardCasesOf` splits the guards by production (design TDO-1 D1): a case whose last guard receipt was taken at the
 * asked production is an own-production case, one taken at another production is refusing.
 */
import {
	TDO_CASE,
	TDO_PRODUCTION_P,
	TDO_PRODUCTION_Q,
} from '../../../test/tdo-guard-production.constants.ts'
import { guardCasesOf } from './rollback-guard.ts'

import { describe, expect, it } from 'vitest'

import type { GuardCase, TddLedger } from './tdd.types.ts'

const CASE_HASH = 'c'.repeat(64)
const GREEN_AT = '2026-12-25T10:00:00.000Z'

/** A ledger whose one case has a green taken at production P. */
const LEDGER: TddLedger = {
	version: 3,
	entries: [
		{
			kind: 'green',
			file: TDO_CASE.file,
			name: TDO_CASE.name,
			project: '',
			testFileHash: 'f'.repeat(64),
			caseHash: CASE_HASH,
			productionHash: TDO_PRODUCTION_P,
			at: GREEN_AT,
		},
	],
}

const KEPT_AT = '2026-12-25T11:00:00.000Z'

/** The green at P, then the case kept (flagged) at Q: the last guard receipt is the kept one. */
const LEDGER_KEPT_AT_Q: TddLedger = {
	version: 3,
	entries: [
		...LEDGER.entries,
		{
			kind: 'kept',
			file: TDO_CASE.file,
			name: TDO_CASE.name,
			project: '',
			testFileHash: 'f'.repeat(64),
			caseHash: CASE_HASH,
			productionHash: TDO_PRODUCTION_Q,
			flags: ['test code changed around it'],
			at: KEPT_AT,
		},
	],
}

const GUARD: GuardCase = {
	testCase: { file: TDO_CASE.file, name: TDO_CASE.name, project: '' },
	caseHash: CASE_HASH,
	greenAt: GREEN_AT,
}

describe('guardCasesOf splits the guards by production', () => {
	it.each([
		{
			ledger: LEDGER,
			title: 'a green at P, asked at P -> an own-production case, none refusing',
			productionHash: TDO_PRODUCTION_P,
			expected: { refusing: [], ownProduction: [GUARD] },
		},
		{
			ledger: LEDGER,
			title: 'the same ledger asked at another production -> refusing, none own-production',
			productionHash: TDO_PRODUCTION_Q,
			expected: { refusing: [GUARD], ownProduction: [] },
		},
		{
			ledger: LEDGER_KEPT_AT_Q,
			title:
				'a green at P then a flagged kept at Q, asked at Q -> own-production (the last guard receipt decides, not the last green)',
			productionHash: TDO_PRODUCTION_Q,
			expected: {
				refusing: [],
				ownProduction: [{ ...GUARD, greenAt: GREEN_AT }],
			},
		},
	])('$title', ({ ledger, productionHash, expected }) => {
		expect(guardCasesOf({ ledger, files: new Set([TDO_CASE.file]), productionHash })).toEqual(
			expected,
		)
	})
})
