/**
 * The verdict on a file whose run skipped every case: the run-time reason only when the source shows a case under a
 * `skipIf` / `runIf` whose argument a run decides and nothing in the source skips it; the reason true for every other
 * shape otherwise; a collect never says it. The listing set of the state's zero-case filter.
 */
import { realpathSync } from 'node:fs'
import { join } from 'node:path'

import {
	AS_WRITTEN_TEXT,
	CONDITION_DEFAULT_SUITE,
	CONDITION_TEXT_HEAD,
	EXPECTED_SKIPPED_AT_RUN_REASON,
	GATED_WITH_OPTIONS_SKIP_TEXT,
	GATED_WITH_OPTIONS_TODO_TEXT,
	HOOK_THROWS_TEXT,
	LOCATED_FORMS,
	MIXED_TEXT,
	NO_EVIDENCE_FORMS,
	OPTIONS_SKIP_TEXT,
	PYTEST_SKIPPED_TEXT,
	RUN_IF_FALSE_TEXT,
	RUN_IF_VARIABLE_TEXT,
	RUN_SKIP_TEXT,
	RUN_TIME_FORMS,
	SKIP_AROUND_GATED_TEXT,
	SUITE_OPTIONS_SKIP_TEXT,
} from '../../../test/run-time-skip.constants.ts'
import { everyCaseSelected } from './run-time-skip.constants.ts'
import { unlistedZeroCaseFiles } from './tdd-state.ts'
import { ZERO_CASE_REASONS } from './tdd.constants.ts'
import { judgeZeroCaseFiles } from './zero-case-verdict.ts'

import { describe, expect, it } from 'vitest'

import type { ConditionForm, LocatedForm } from '../../../test/run-time-skip.constants.ts'
import type {
	CaseSelection,
	OutsideError,
	ReportedCase,
	SourceLocation,
	TestRunner,
} from './tdd.types.ts'

const TEST_FILE = 'src/a.test.ts'
const PYTEST_FILE = 'tests/test_a.py'
/** Any existing folder: the verdict only matches the modules' paths against it. */
const ROOT = realpathSync.native(process.cwd())

/**
 * The place of each case call of a text: a line starting with `it`, at its first column. Limit: a case call that
 * starts a line another way (`test(`, `await it(`, a call inside a line) is not found.
 */
function caseLocationsOf(text: string): SourceLocation[] {
	return text.split('\n').flatMap((line, index) => {
		const indent = /^(\s*)it\b/.exec(line)
		return indent ? [{ line: index + 1, column: indent[1].length + 1 }] : []
	})
}

/** The refusals the verdict gives for a run (or a collect) that reports every case of `text` skipped. */
function refusalsOf(params: {
	text: string
	locations?: readonly (SourceLocation | undefined)[]
	collectOnly?: boolean
	file?: string
	runner?: TestRunner
	/** The cases the run selected, by their reported name (`case <index>`); every case by default. */
	selected?: CaseSelection
	/** The project every case is reported in; the unnamed one by default. */
	project?: string
	/** The errors of the run no case holds (a suite's hook), as the module reports them; none by default. */
	outsideErrors?: OutsideError[]
}) {
	const file = params.file ?? TEST_FILE
	const cases: ReportedCase[] = (params.locations ?? caseLocationsOf(params.text)).map(
		(location, index) => ({
			name: `case ${index}`,
			state: 'skipped',
			project: params.project ?? '',
			location,
			errors: [],
		}),
	)
	return called(
		() =>
			judgeZeroCaseFiles({
				root: ROOT,
				configs: { configs: [], defaultConfig: undefined },
				modules: [
					{
						file: join(ROOT, file),
						runner: params.runner ?? 'vitest',
						errors: [],
						cases,
						...(params.outsideErrors && { outsideErrors: params.outsideErrors }),
					},
				],
				files: [{ file, text: params.text, baseText: undefined }],
				unlisted: [],
				collectOnly: params.collectOnly ?? false,
				selected: params.selected ?? everyCaseSelected,
			}).refused,
	)
}

/** What `call` answers, called under an assertion: what it throws fails the case on it. */
function called<Answer>(call: () => Answer): Answer {
	const answers: Answer[] = []
	expect(() => answers.push(call())).not.toThrow()
	return answers[0]
}

/** The text of one form: its case under its suite. */
function conditionTextOf(form: ConditionForm): string {
	return `${CONDITION_TEXT_HEAD}${form.suite ?? CONDITION_DEFAULT_SUITE}, ${form.async ? 'async ' : ''}() => {\n\t${form.call}('a', () => {})\n})\n`
}

/** `form → reason` of every form, each run reporting its one case skipped. */
function reasonsOfForms(forms: readonly ConditionForm[]): Record<string, string | undefined> {
	return Object.fromEntries(
		forms.map((form) => [
			form.form,
			refusalsOf({ text: conditionTextOf(form), file: form.file })[0]?.reason,
		]),
	)
}

/** The places a run reports the cases of a located form at: each the start of the form's `at` in its text. */
function locationsOfForm(form: LocatedForm): SourceLocation[] {
	const lines = form.text.split('\n')
	const index = lines.findIndex((line) => line.includes(form.at))
	const location = { line: index + 1, column: lines[index].indexOf(form.at) + 1 }
	return Array.from({ length: form.cases }, () => location)
}

/** `form → reason` of every located form, each run reporting its cases skipped where vitest locates them. */
function reasonsOfLocatedForms(forms: readonly LocatedForm[]): Record<string, string | undefined> {
	return Object.fromEntries(
		forms.map((form) => [
			form.form,
			refusalsOf({ text: form.text, locations: locationsOfForm(form) })[0]?.reason,
		]),
	)
}

/** `form → reason` of one expected reason for every form. */
function everyFormReason(params: {
	forms: readonly Pick<ConditionForm, 'form'>[]
	reason: string
}): Record<string, string> {
	return Object.fromEntries(params.forms.map((form) => [form.form, params.reason]))
}

/** The one refusal of `TEST_FILE`, as the verdict states it. */
function refusal(reason: string) {
	return [{ file: TEST_FILE, reason }]
}

const ROWS: { id: string; title: string; actual: () => unknown; expected: unknown }[] = [
	{
		id: 'Z1',
		title:
			'a suite skipped by a variable around two cases, all skipped at the run → the run-time reason',
		actual: () => refusalsOf({ text: RUN_SKIP_TEXT }),
		expected: refusal(EXPECTED_SKIPPED_AT_RUN_REASON),
	},
	{
		id: 'Z2',
		title: 'two cases skipped by `it.skip` → the reason true for every skip, not the run-time one',
		actual: () => refusalsOf({ text: AS_WRITTEN_TEXT }),
		expected: refusal(ZERO_CASE_REASONS.allSkipped),
	},
	{
		id: 'Z3',
		title:
			'one case skipped by the source, one by a variable → the run-time reason (one gated case is evidence)',
		actual: () => refusalsOf({ text: MIXED_TEXT }),
		expected: refusal(EXPECTED_SKIPPED_AT_RUN_REASON),
	},
	{
		id: 'Z4',
		title: 'a collect of the gated suite → no refusal: a collect cannot tell a skip at this run',
		actual: () => refusalsOf({ text: RUN_SKIP_TEXT, collectOnly: true }),
		expected: [],
	},
	{
		id: 'Z5',
		title:
			'a pytest file of two skipped cases → the reason true for every skip: no condition call in its text',
		actual: () =>
			refusalsOf({
				text: PYTEST_SKIPPED_TEXT,
				file: PYTEST_FILE,
				runner: 'pytest',
				locations: [
					{ line: 3, column: 1 },
					{ line: 7, column: 1 },
				],
			}),
		expected: [{ file: PYTEST_FILE, reason: ZERO_CASE_REASONS.allSkipped }],
	},
	{
		id: 'Z6',
		title: 'a case skipped by `{ skip: true }` options → the reason true for every skip',
		actual: () => refusalsOf({ text: OPTIONS_SKIP_TEXT }),
		expected: refusal(ZERO_CASE_REASONS.allSkipped),
	},
	{
		id: 'Z7',
		title: 'a case under `runIf(false)` → the reason true for every skip: the source decided it',
		actual: () => refusalsOf({ text: RUN_IF_FALSE_TEXT }),
		expected: refusal(ZERO_CASE_REASONS.allSkipped),
	},
	{
		id: 'Z8',
		title: 'a case under `runIf(<variable>)` → the run-time reason',
		actual: () => refusalsOf({ text: RUN_IF_VARIABLE_TEXT }),
		expected: refusal(EXPECTED_SKIPPED_AT_RUN_REASON),
	},
	{
		id: 'Z9',
		title:
			'`describe.skip` around a gated case → the reason true for every skip: the source skips it',
		actual: () => refusalsOf({ text: SKIP_AROUND_GATED_TEXT }),
		expected: refusal(ZERO_CASE_REASONS.allSkipped),
	},
	{
		id: 'Z10',
		title: 'a gated case whose options hold `skip: true` → the reason true for every skip',
		actual: () => refusalsOf({ text: GATED_WITH_OPTIONS_SKIP_TEXT }),
		expected: refusal(ZERO_CASE_REASONS.allSkipped),
	},
	{
		id: 'Z11',
		title:
			'every form of a gate a run decides (leaves, nodes over a leaf, chains) → the run-time reason for each form',
		actual: () => reasonsOfForms(RUN_TIME_FORMS),
		expected: everyFormReason({ forms: RUN_TIME_FORMS, reason: EXPECTED_SKIPPED_AT_RUN_REASON }),
	},
	{
		id: 'Z12',
		title:
			'every form the source decides or no list names, and a case with no location → the reason true for every skip for each form',
		actual: () => ({
			...reasonsOfForms(NO_EVIDENCE_FORMS),
			'no location': refusalsOf({ text: RUN_SKIP_TEXT, locations: [undefined] })[0]?.reason,
		}),
		expected: {
			...everyFormReason({ forms: NO_EVIDENCE_FORMS, reason: ZERO_CASE_REASONS.allSkipped }),
			'no location': ZERO_CASE_REASONS.allSkipped,
		},
	},
	{
		id: 'Z13',
		title:
			'the state lists the cases of `allSkipped` and `skippedAtRun` only: the other zero-case refusals are unlisted',
		actual: () => {
			const answers: string[][] = []
			expect(() =>
				answers.push(
					unlistedZeroCaseFiles([
						{ file: 'a.test.ts', reason: ZERO_CASE_REASONS.allSkipped },
						{ file: 'b.test.ts', reason: EXPECTED_SKIPPED_AT_RUN_REASON },
						{ file: 'c.test.ts', reason: ZERO_CASE_REASONS.noCase },
						{ file: 'd.test.ts', reason: ZERO_CASE_REASONS.otherConfig },
					]),
				),
			).not.toThrow()
			return answers[0]
		},
		expected: ['c.test.ts', 'd.test.ts'],
	},
	{
		id: 'Z14',
		title:
			'a red run that selected only the written skip, its gated sibling skipped by the name filter → the reason true for every skip, a case the run left out is no evidence',
		actual: () =>
			refusalsOf({ text: MIXED_TEXT, selected: (testCase) => testCase.name === 'case 0' }),
		expected: refusal(ZERO_CASE_REASONS.allSkipped),
	},
	{
		id: 'Z15',
		title: 'a gated case whose options hold `todo: true` → the reason true for every skip',
		actual: () => refusalsOf({ text: GATED_WITH_OPTIONS_TODO_TEXT }),
		expected: refusal(ZERO_CASE_REASONS.allSkipped),
	},
	{
		id: 'Z16',
		title:
			'a red run that selected the gated case of one project, by file, name and project → the run-time reason',
		actual: () =>
			refusalsOf({
				text: MIXED_TEXT,
				project: 'unit',
				selected: ({ file, name, project }) =>
					file === TEST_FILE && name === 'case 1' && project === 'unit',
			}),
		expected: refusal(EXPECTED_SKIPPED_AT_RUN_REASON),
	},
	{
		id: 'Z17',
		title:
			'a gated case in a suite whose options hold `skip: true` → the reason true for every skip',
		actual: () => refusalsOf({ text: SUITE_OPTIONS_SKIP_TEXT }),
		expected: refusal(ZERO_CASE_REASONS.allSkipped),
	},
	{
		id: 'Z18',
		title:
			'a gated suite whose `beforeAll` threw, its case reported skipped → the reason true for every skip: the hook failed, not the condition',
		actual: () =>
			refusalsOf({
				text: HOOK_THROWS_TEXT,
				outsideErrors: [
					{
						where: `${join(ROOT, TEST_FILE)} > synced data`,
						error: {
							name: 'Error',
							message: 'no data',
							frames: [{ file: join(ROOT, TEST_FILE), line: 5, column: 9 }],
						},
					},
				],
			}),
		expected: refusal(ZERO_CASE_REASONS.allSkipped),
	},
	{
		id: 'Z19',
		title:
			'gated `each` / `for` / two-gate chains and a gated suite `each`, located where vitest reports them → the run-time reason for each form',
		actual: () => reasonsOfLocatedForms(LOCATED_FORMS),
		expected: everyFormReason({ forms: LOCATED_FORMS, reason: EXPECTED_SKIPPED_AT_RUN_REASON }),
	},
]

describe('the verdict on a run that skipped every case of a file', () => {
	it.each(ROWS)('$id: $title', ({ actual, expected }) => {
		expect(actual()).toEqual(expected)
	})
})
