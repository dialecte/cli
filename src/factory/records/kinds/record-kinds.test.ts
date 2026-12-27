/** The kinds the cli ships hold the forms a kind schema takes (K1). */
import { kindRegistryFaultsOf, newestKindOf } from '../kind-registry.ts'
import { RECORD_KINDS } from './record-kinds.constants.ts'

import { describe, expect, it } from 'vitest'

describe('the record kinds the cli ships', () => {
	it('K1: handoff version 1 is registered and no kind is outside the forms', () => {
		expect({
			version: newestKindOf({ registry: RECORD_KINDS, kind: 'handoff' })?.version,
			faults: kindRegistryFaultsOf({ registry: RECORD_KINDS }),
		}).toEqual({ version: 1, faults: [] })
	})
})
