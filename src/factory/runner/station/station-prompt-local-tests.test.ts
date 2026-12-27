/**
 * `stationPromptOf` and the local test set (CF-2 rows 2.1-2.3): a station that edits, run as a session, is told the
 * lot's set; a review station and the print form are not; a prime with no `tests` prints what it always did.
 */
import { primeFixtureOf } from '../__tests__/station-kit.ts'
import { stationPromptOf } from './station-prompt.ts'

import { describe, expect, it } from 'vitest'

import type { RunnableStation } from './station-run.types.ts'

const TESTS =
	"dialecte tdd red, then a whole dialecte tdd green (it first runs check, rules). The whole suite is CI's: run no gate --fast, no gate --full, no contrib and no whole suite here, unless a next line or a refusal names one, and a mutation run only when the lot's mutation switch or its brief asks for one"

const LOCAL_TESTS_PROMPT_LINE =
	"Local tests of the lot: dialecte tdd red, then a whole dialecte tdd green (it first runs check, rules). The whole suite is CI's: run no gate --fast, no gate --full, no contrib and no whole suite here, unless a next line or a refusal names one, and a mutation run only when the lot's mutation switch or its brief asks for one"

const LINE_OPENING = 'Local tests of the lot:'

const DEFINITION = ['- Fixture definition.']

type Form = 'session' | 'print'

/** The prompt lines of a station run, its prime with the lot's local test set or without one. */
function promptLinesOf(params: { station: RunnableStation; form: Form; tests?: string }): string[] {
	const { station, form, tests } = params
	return stationPromptOf({
		prime: { ...primeFixtureOf({ station }), ...(tests !== undefined && { tests }) },
		station,
		definition: DEFINITION,
		verdicts: { words: [], required: false },
		form,
	}).split('\n')
}

const TOLD: { station: RunnableStation }[] = [
	{ station: 'test-writer' },
	{ station: 'implementer' },
	{ station: 'fixer' },
]

const NOT_TOLD: { station: RunnableStation; form: Form }[] = [
	{ station: 'test-reviewer', form: 'session' },
	{ station: 'reviewer', form: 'session' },
	{ station: 'independent-reviewer', form: 'session' },
	{ station: 'test-writer', form: 'print' },
	{ station: 'implementer', form: 'print' },
	{ station: 'fixer', form: 'print' },
]

describe('stationPromptOf tells a station that edits its local test set', () => {
	it.each(TOLD)('2.1 $station, session form → the line, once, and nothing else moves', (row) => {
		const { station } = row
		const without = promptLinesOf({ station, form: 'session' })

		const lines = promptLinesOf({ station, form: 'session', tests: TESTS })

		expect(lines.filter((line) => line.startsWith(LINE_OPENING))).toEqual([LOCAL_TESTS_PROMPT_LINE])
		expect(lines.filter((line) => line !== LOCAL_TESTS_PROMPT_LINE)).toEqual(without)
	})

	it.each(NOT_TOLD)('2.2 $station, $form form → no local tests line', (row) => {
		const { station, form } = row

		const lines = promptLinesOf({ station, form, tests: TESTS })

		expect(lines.filter((line) => line.startsWith(LINE_OPENING))).toEqual([])
		expect(lines).toEqual(promptLinesOf({ station, form }))
	})

	it('2.3 a prime with no `tests` → the prompt byte for byte as before', () => {
		const prompt = stationPromptOf({
			prime: primeFixtureOf({ station: 'implementer' }),
			station: 'implementer',
			definition: DEFINITION,
			verdicts: { words: [], required: false },
			form: 'session',
		})

		expect(prompt).toBe(
			[
				'You run the `implementer` station of the lot lot-a, step 1, attempt 1.',
				"Your station's definition (the dialecte-lot skill, section `implementer`):",
				'  - Fixture definition.',
				'Work only in /work/lot-a. Brief: /store/lot-a/brief.json. Plan: /store/lot-a/plan.md. Design: /store/lot-a/design.md.',
				'Scope: 1 entries',
				'  src/a.ts',
				'Commands that run without asking, one plain command per call (no pipes, quotes, redirects, && or ;): pwd; ls [<path>].',
				"Any other command waits for a person's answer or is refused: ask only for the commands you need. Read and search files with your file tools, not with a command.",
				"Do not run `dialecte lot station`: the runner records this station's start and end.",
				'Never: commit, stage (`git add`), push, merge, `git stash`, `git reset`, `git restore`, `git checkout --`, `rm`; nothing outside the worktree your brief names. Your brief is your whole context.',
			].join('\n'),
		)
	})
})
