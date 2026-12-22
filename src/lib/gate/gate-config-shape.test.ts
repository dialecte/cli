/**
 * `dialecte.gate` is an object of step lists: a gate that is null, a number, a text or a list is refused with a
 * `GateConfigError`, whatever verb reads the config.
 */
import { thrownBy } from '../../../test/thrown-by.ts'
import { GATE_NOT_AN_OBJECT } from './gate-config.constants.ts'
import { GateConfigError, validateGateConfig } from './gate-config.ts'

import { describe, expect, it } from 'vitest'

import type { PackageJson } from '../package-json.types.ts'

const NOT_AN_OBJECT_ROWS: { label: string; gate: unknown }[] = [
	{ label: 'V-1 a null gate', gate: null },
	{ label: 'V-2 a number', gate: 3 },
	{ label: 'V-3 a list', gate: [] },
	{ label: 'V-4 a text', gate: 'fast' },
]

describe('validateGateConfig: a gate that is no object', () => {
	it.each(NOT_AN_OBJECT_ROWS)('$label → a GateConfigError naming it', ({ gate }) => {
		const error = thrownBy(() => validateGateConfig({ dialecte: { gate } } as PackageJson))

		expect(error).toBeInstanceOf(GateConfigError)
		expect(error?.message).toBe(GATE_NOT_AN_OBJECT)
	})
})
