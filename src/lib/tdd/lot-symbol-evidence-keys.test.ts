import { evidenceOfCase } from '../../../test/lot-symbol-evidence-fixtures.ts'
import {
	ADDED_KEY_CASES,
	HELD_BY_THE_BASE_CASES,
	HELPER_KEY_CASES,
	LINE_CASES,
	NAME_AND_KEY_CASES,
	NO_EVIDENCE_CASES,
	NOT_A_READ_CASES,
	OPEN_BASE_CASES,
	READ_SHAPE_CASES,
	UNNAMED_KEY_CASES,
	WRITTEN_KEY_CASES,
} from '../../../test/lot-symbol-evidence-keys.constants.ts'
import { evidenceLinesOf } from './lot-symbol-evidence-lines.ts'

import { describe, expect, it } from 'vitest'

describe('lotSymbolEvidenceOf: a key the lot adds to an exported object', () => {
	it.each(Object.entries(ADDED_KEY_CASES))('%s', (_name, fixture) => {
		expect(evidenceOfCase(fixture)).toStrictEqual(fixture.expected)
	})
})

describe('lotSymbolEvidenceOf: the ways an added key is read', () => {
	it.each(Object.entries(READ_SHAPE_CASES))('%s', (_name, fixture) => {
		expect(evidenceOfCase(fixture)).toStrictEqual(fixture.expected)
	})

	it.each(Object.entries(HELPER_KEY_CASES))('%s', (_name, fixture) => {
		expect(evidenceOfCase(fixture)).toStrictEqual(fixture.expected)
	})
})

describe('lotSymbolEvidenceOf: the keys each side writes', () => {
	it.each(Object.entries(WRITTEN_KEY_CASES))('%s', (_name, fixture) => {
		expect(evidenceOfCase(fixture)).toStrictEqual(fixture.expected)
	})
})

describe('lotSymbolEvidenceOf: a base object that may already hold the key', () => {
	it.each(Object.entries(OPEN_BASE_CASES))('%s', (_name, fixture) => {
		expect(evidenceOfCase(fixture)).toStrictEqual(fixture.expected)
	})
})

describe('lotSymbolEvidenceOf: what the base may hold by another writing', () => {
	it.each(Object.entries(HELD_BY_THE_BASE_CASES))('%s', (_name, fixture) => {
		expect(evidenceOfCase(fixture)).toStrictEqual(fixture.expected)
	})
})

describe('lotSymbolEvidenceOf: a text or a base object that gives no evidence', () => {
	it.each(Object.entries(NO_EVIDENCE_CASES))('%s', (_name, fixture) => {
		expect(evidenceOfCase(fixture)).toStrictEqual(fixture.expected)
	})
})

describe('lotSymbolEvidenceOf: what names no added key', () => {
	it.each(Object.entries(NOT_A_READ_CASES))('%s', (_name, fixture) => {
		expect(evidenceOfCase(fixture)).toStrictEqual(fixture.expected)
	})

	it.each(Object.entries(UNNAMED_KEY_CASES))('%s', (_name, fixture) => {
		expect(evidenceOfCase(fixture)).toStrictEqual(fixture.expected)
	})
})

describe('lotSymbolEvidenceOf: names and keys together', () => {
	it.each(Object.entries(NAME_AND_KEY_CASES))('%s', (_name, fixture) => {
		expect(evidenceOfCase(fixture)).toStrictEqual(fixture.expected)
	})
})

describe('evidenceLinesOf: entries with keys', () => {
	it.each(Object.entries(LINE_CASES))('%s', (_name, { evidence, expected }) => {
		expect(evidenceLinesOf(evidence)).toEqual(expected)
	})
})
