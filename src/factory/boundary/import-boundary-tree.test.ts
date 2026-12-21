/**
 * The real factory folder held to the boundary: every module it reaches outside itself, through every import
 * channel, is on the pending list and the list holds nothing else; the list is the frozen baseline and only shrinks.
 */
import { join } from 'node:path'

import { crossingReportOf } from './__tests__/crossing-scan.ts'
import { PENDING_CROSSINGS } from './import-boundary.constants.ts'

import { describe, expect, it } from 'vitest'

const PACKAGE_ROOT = join(import.meta.dirname, '..', '..', '..')

/** The modules the factory still reaches outside itself: factory-side modules not moved yet, and test support. */
const BASELINE = [
	'src/lib/models/model-tiers.types.ts',
	'src/lib/pid-lock.ts',
	'src/lib/process-alive.ts',
	'src/lib/process-start-time.ts',
	'src/lib/progress/clock.types.ts',
	'src/lib/progress/interrupt-forwarding.ts',
	'src/lib/progress/process-tree.ts',
	'src/lib/progress/progress.constants.ts',
	'src/lib/progress/system-clock.ts',
	'src/lib/stations/station-agents.constants.ts',
	'src/lib/stations/station-agents.types.ts',
	'src/lib/store/state-folder.ts',
	'src/lib/store/store.types.ts',
	'test/fake-clock.ts',
	'test/json-schema-faults.ts',
	'test/json-schema-faults.types.ts',
]

describe('the factory folder against its import boundary', () => {
	it('every source file under src/factory, every import channel -> no unlisted crossing, no stale pending entry, no scanner miss', () => {
		const report = crossingReportOf({ packageRoot: PACKAGE_ROOT, pending: PENDING_CROSSINGS })

		expect(report).toEqual({ unlisted: [], stale: [], scannerMisses: [] })
	})

	it('the pending crossings -> exactly the frozen baseline, so the list only shrinks', () => {
		expect([...PENDING_CROSSINGS].sort()).toEqual(BASELINE)
	})
})
