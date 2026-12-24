/** The table from a record's mode to its command, and the guard that a word is one of the record modes. */
import { isGateRecordMode, recordCommandOf } from './record-mode-commands.ts'

import { describe, expect, it } from 'vitest'

import type { GateRecordMode } from './gate-records.types.ts'

describe('recordCommandOf: the command that writes a record of each mode', () => {
	it.each<{ mode: GateRecordMode; command: string }>([
		{ mode: 'fast', command: 'gate --fast' },
		{ mode: 'full', command: 'gate --full' },
		{ mode: 'release', command: 'gate --release' },
		{ mode: 'hook', command: 'gate --hook' },
		{ mode: 'hook-gate', command: 'gate --hook' },
		{ mode: 'contrib', command: 'contrib' },
	])('$mode → $command', ({ mode, command }) => {
		expect(recordCommandOf({ mode })).toBe(command)
	})
})

describe('isGateRecordMode: whether a word is one of the six record modes', () => {
	it.each([
		{ value: 'fast', expected: true },
		{ value: 'full', expected: true },
		{ value: 'release', expected: true },
		{ value: 'hook', expected: true },
		{ value: 'hook-gate', expected: true },
		{ value: 'contrib', expected: true },
		{ value: 'banana', expected: false },
		{ value: '', expected: false },
	])('"$value" → $expected', ({ value, expected }) => {
		expect(isGateRecordMode({ value })).toBe(expected)
	})
})
