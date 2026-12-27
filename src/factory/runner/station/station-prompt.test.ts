/**
 * `stationPromptOf`: the prompt of a station run, line by line (M-4a-d). The lines are written out here: the
 * position, the embedded definition, the files, the printed parts, the fixed lines and the verdict line.
 */
import { primeFixtureOf } from '../__tests__/station-kit.ts'
import { stationPromptOf } from './station-prompt.ts'

import { describe, expect, it } from 'vitest'

const NEVER_LINE =
	'Never: commit, stage (`git add`), push, merge, `git stash`, `git reset`, `git restore`, `git checkout --`, `rm`; nothing outside the worktree your brief names. Your brief is your whole context.'

const LIST_OPENING =
	'Commands that run without asking, one plain command per call (no pipes, quotes, redirects, && or ;): '

const REST_LINE =
	"Any other command waits for a person's answer or is refused: ask only for the commands you need. Read and search files with your file tools, not with a command."

const EDIT_LINES = [`${LIST_OPENING}pwd; ls [<path>].`, REST_LINE]

const REVIEW_LINES = [
	`${LIST_OPENING}pwd; ls [<path>]; git status [-- <path>]; git diff [<rev> [<rev>]] [-- <path>]; git log [--max-count=<n>] [<rev>] [-- <path>]; git show <rev>. Write a revision as main...HEAD (no ~, ^, @{} or -<n>).`,
	REST_LINE,
	"Tests and checks are CI's, not yours: do not run them or the gate; judge from the diff and the history.",
]

const DENIED_LINE = 'Shell commands are denied in this run: use your file tools.'

const RECORD_LINE =
	"Do not run `dialecte lot station`: the runner records this station's start and end."

function definitionOf(params: { station: string }): string[] {
	return [`- Fixture definition of ${params.station}.`, '- It does its one job.']
}

describe('stationPromptOf: a prime and its station -> the prompt lines, exact', () => {
	it('a test-writer prime with scope and findings -> every part, no verdict line', () => {
		expect(
			stationPromptOf({
				prime: primeFixtureOf({
					station: 'test-writer',
					step: 2,
					scope: ['src/a.ts', 'src/b.ts', 'src/c.ts'],
					findings: [
						{
							id: 'f-1',
							round: 1,
							severity: 'high',
							at: 'src/a.ts:4',
							text: 'the name is wrong',
							state: 'open',
						},
						{
							id: 'f-2',
							round: null,
							severity: 'low',
							at: 'src/b.ts',
							text: 'a nit',
							state: 'open',
						},
					],
				}),
				station: 'test-writer',
				definition: definitionOf({ station: 'test-writer' }),
				verdicts: { words: [], required: false },
				form: 'session',
			}).split('\n'),
		).toEqual([
			'You run the `test-writer` station of the lot lot-a, step 2, attempt 1.',
			"Your station's definition (the dialecte-lot skill, section `test-writer`):",
			'  - Fixture definition of test-writer.',
			'  - It does its one job.',
			'Work only in /work/lot-a. Brief: /store/lot-a/brief.json. Plan: /store/lot-a/plan.md. Design: /store/lot-a/design.md.',
			'Scope: 3 entries',
			'  src/a.ts',
			'  src/b.ts',
			'  src/c.ts',
			'Open findings: 2',
			'  f-1 round 1 high src/a.ts:4: the name is wrong',
			'  f-2 round - low src/b.ts: a nit',
			...EDIT_LINES,
			RECORD_LINE,
			NEVER_LINE,
		])
	})

	it('a reviewer prime with a question -> the question printed, the required verdict line last', () => {
		expect(
			stationPromptOf({
				prime: primeFixtureOf({
					station: 'reviewer',
					round: 1,
					questions: [{ id: 'q-1', audience: 'user', text: 'which bound?' }],
				}),
				station: 'reviewer',
				definition: definitionOf({ station: 'reviewer' }),
				verdicts: { words: ['approve', 'fix-then-repass'], required: true },
				form: 'session',
			}).split('\n'),
		).toEqual([
			'You run the `reviewer` station of the lot lot-a, round 1, attempt 1.',
			"Your station's definition (the dialecte-lot skill, section `reviewer`):",
			'  - Fixture definition of reviewer.',
			'  - It does its one job.',
			'Work only in /work/lot-a. Brief: /store/lot-a/brief.json. Plan: /store/lot-a/plan.md. Design: /store/lot-a/design.md.',
			'Scope: 1 entries',
			'  src/a.ts',
			'Open questions: 1',
			'  q-1 (user): which bound?',
			...REVIEW_LINES,
			RECORD_LINE,
			NEVER_LINE,
			'End your last message with one line: verdict: approve|fix-then-repass',
		])
	})

	it('an implementer prime -> the optional back line is last', () => {
		expect(
			stationPromptOf({
				prime: primeFixtureOf({ station: 'implementer', step: 1 }),
				station: 'implementer',
				definition: definitionOf({ station: 'implementer' }),
				verdicts: { words: ['back'], required: false },
				form: 'session',
			}).split('\n'),
		).toEqual([
			'You run the `implementer` station of the lot lot-a, step 1, attempt 1.',
			"Your station's definition (the dialecte-lot skill, section `implementer`):",
			'  - Fixture definition of implementer.',
			'  - It does its one job.',
			'Work only in /work/lot-a. Brief: /store/lot-a/brief.json. Plan: /store/lot-a/plan.md. Design: /store/lot-a/design.md.',
			'Scope: 1 entries',
			'  src/a.ts',
			...EDIT_LINES,
			RECORD_LINE,
			NEVER_LINE,
			'If the tests cannot be made to pass as written, end your last message with one line: verdict: back',
		])
	})

	it('a fixer prime with no plan, design, attempt or scope -> the brief alone, no attempt in the first line', () => {
		expect(
			stationPromptOf({
				prime: primeFixtureOf({
					station: 'fixer',
					round: 1,
					plan: null,
					design: null,
					attempt: null,
					scope: [],
				}),
				station: 'fixer',
				definition: definitionOf({ station: 'fixer' }),
				verdicts: { words: ['fixed', 'disagreed'], required: true },
				form: 'session',
			}).split('\n'),
		).toEqual([
			'You run the `fixer` station of the lot lot-a, round 1.',
			"Your station's definition (the dialecte-lot skill, section `fixer`):",
			'  - Fixture definition of fixer.',
			'  - It does its one job.',
			'Work only in /work/lot-a. Brief: /store/lot-a/brief.json.',
			...EDIT_LINES,
			RECORD_LINE,
			NEVER_LINE,
			'End your last message with one line: verdict: fixed|disagreed',
		])
	})
})

describe('stationPromptOf: the print form -> shell commands are denied, no command is listed', () => {
	it('a test-writer prime in print form -> the denied line in place of the command lines', () => {
		expect(
			stationPromptOf({
				prime: primeFixtureOf({ station: 'test-writer', step: 1 }),
				station: 'test-writer',
				definition: definitionOf({ station: 'test-writer' }),
				verdicts: { words: [], required: false },
				form: 'print',
			}).split('\n'),
		).toEqual([
			'You run the `test-writer` station of the lot lot-a, step 1, attempt 1.',
			"Your station's definition (the dialecte-lot skill, section `test-writer`):",
			'  - Fixture definition of test-writer.',
			'  - It does its one job.',
			'Work only in /work/lot-a. Brief: /store/lot-a/brief.json. Plan: /store/lot-a/plan.md. Design: /store/lot-a/design.md.',
			'Scope: 1 entries',
			'  src/a.ts',
			DENIED_LINE,
			RECORD_LINE,
			NEVER_LINE,
		])
	})
})
