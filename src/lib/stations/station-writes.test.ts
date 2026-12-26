import { STATIONS } from './station-agents.constants.ts'

/** What each station writes in a lot's worktree: the kinds of file its definition names (G1-TE step 1). */
import { describe, expect, it } from 'vitest'

import type { StationFileKind } from '../store/station-kind-refusal.types.ts'

const EXPECTED_WRITES: [string, readonly StationFileKind[]][] = [
	['test-writer', ['test']],
	['test-reviewer', []],
	['implementer', ['production']],
	['implementer-strong', ['production']],
	['reviewer', []],
	['independent-reviewer', []],
	['fixer', ['test', 'production']],
	['eval-runner', []],
	['grader', []],
	['standard-reader', []],
	['searcher', []],
]

describe('station definitions: what each station writes', () => {
	it('D1: every station names the kinds of file it writes, as the table says', () => {
		expect(STATIONS.map((definition) => [definition.name, definition.writes])).toEqual(
			EXPECTED_WRITES,
		)
	})
})
