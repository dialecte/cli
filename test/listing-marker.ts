/**
 * Tells from outside whether a verb listed the cases: a listed test file writes a marker when it is collected, only
 * while the environment variable names the marker (armed for the act alone, never for a setup's own runs).
 */
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	LISTING_MARKER_TEST,
	LISTING_MARKER_TEST_FILE,
	LISTING_MARKER_VARIABLE,
} from './listing-marker.constants.ts'
import { temporaryFolder } from './scratch-repository.ts'

import { vi } from 'vitest'

/** Puts the marker test in `worktree` and arms the variable; the marker's path. Pair with `vi.unstubAllEnvs`. */
export function armListingMarker(params: { worktree: string }): string {
	writeFileSync(join(params.worktree, LISTING_MARKER_TEST_FILE), LISTING_MARKER_TEST)
	const marker = join(temporaryFolder('listing-marker-'), 'marker')
	vi.stubEnv(LISTING_MARKER_VARIABLE, marker)
	return marker
}

/** Whether a listing collected the marker test. */
export function markerWritten(marker: string): boolean {
	return existsSync(marker)
}
