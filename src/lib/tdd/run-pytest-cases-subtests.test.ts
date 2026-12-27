/**
 * A subtest's report (the `subtests` fixture, unittest's `self.subTest`) never replaces its pytest case's own
 * outcome, it can only fail it: the states and errors the cli's pytest plugin reports of such cases.
 */
import {
	CONFTEST_FILE,
	PYTHON_RUN_CASE_TIMEOUT,
} from '../../../test/tdd-runners-python-workspace.constants.ts'
import { createPythonPackage } from '../../../test/tdd-runners-python-workspace.ts'
import {
	RERUN_CONFTEST_TEXT,
	SUBTESTS_CONFTEST_TEXT,
} from '../../../test/tdd-subtests-workspace.constants.ts'
import { runPytestCases } from './run-pytest-cases.ts'

import { describe, expect, it } from 'vitest'

const SUBTESTS_FILE = 'tests/test_subtests.py'

/** A test file holding `lines`, then `test_beside`, which fails: it explains the run's exit. */
function besideFile(lines: readonly string[]): string {
	return [
		'import unittest',
		'',
		'import pytest',
		'',
		'',
		...lines,
		'',
		'',
		'def test_beside():',
		'    assert 1 == 2',
		'',
	].join('\n')
}

/** A fixture running a passing subtest at teardown. */
const PASSING_TEARDOWN = [
	'@pytest.fixture',
	'def after(subtests):',
	'    yield',
	'    with subtests.test():',
	'        assert True',
	'',
	'',
]

const FAILING_SUBTEST = ['    with subtests.test():', '        assert 1 == 2']
const PASSING_SUBTEST = ['    with subtests.test():', '        assert True']

/** Each case of the run by name: its state and errors; the run's failure when it answered one. */
async function casesOf(params: { text: string; conftest?: string }) {
	const root = createPythonPackage({
		written: {
			[CONFTEST_FILE]: params.conftest ?? SUBTESTS_CONFTEST_TEXT,
			[SUBTESTS_FILE]: params.text,
		},
	})
	const result = await runPytestCases({ root, files: [SUBTESTS_FILE], filter: 'all' })
	if ('failure' in result) return result
	return Object.fromEntries(
		result.flatMap((module) =>
			module.cases.map((testCase) => [
				testCase.name,
				{ state: testCase.state, errors: testCase.errors },
			]),
		),
	)
}

const ASSERTION = [{ name: 'AssertionError' }]

const FAILED_ROWS = [
	{
		title: 'three subtests, the second fails',
		lines: ['def test_case(subtests):', ...PASSING_SUBTEST, ...FAILING_SUBTEST, ...PASSING_SUBTEST],
		state: 'failed',
		errors: ASSERTION,
	},
	{
		title: 'a subtest fails, then another skips',
		lines: [
			'def test_case(subtests):',
			...FAILING_SUBTEST,
			'    with subtests.test():',
			'        pytest.skip("later")',
		],
		state: 'failed',
		errors: ASSERTION,
	},
	{
		title: 'a subtest fails, then the body skips',
		lines: ['def test_case(subtests):', ...FAILING_SUBTEST, '    pytest.skip("later")'],
		state: 'failed',
		errors: ASSERTION,
	},
	{
		title: "a subtest fails in a fixture's setup",
		lines: [
			'@pytest.fixture',
			'def before(subtests):',
			...FAILING_SUBTEST,
			'',
			'',
			'def test_case(before):',
			'    assert True',
		],
		state: 'failed',
		errors: ASSERTION,
	},
	{
		title: 'xfail(raises=ValueError) over a subtest failing an assert',
		lines: [
			'@pytest.mark.xfail(raises=ValueError)',
			'def test_case(subtests):',
			...FAILING_SUBTEST,
		],
		state: 'failed',
		errors: ASSERTION,
	},
	{
		title: 'a subtest fails in a first attempt, the second attempt passes',
		lines: [
			'ATTEMPTS = []',
			'',
			'',
			'@pytest.mark.again',
			'def test_case(subtests):',
			'    ATTEMPTS.append(1)',
			'    with subtests.test():',
			'        assert len(ATTEMPTS) > 1',
		],
		conftest: RERUN_CONFTEST_TEXT,
		state: 'failed',
		errors: ASSERTION,
	},
	{
		title: "the body fails, then a subtest passes in a fixture's teardown",
		lines: [...PASSING_TEARDOWN, 'def test_case(after):', '    assert 1 == 2'],
		state: 'failed',
		errors: ASSERTION,
	},
	{
		title: "the body skips, then a subtest passes in a fixture's teardown",
		lines: [...PASSING_TEARDOWN, 'def test_case(after):', '    pytest.skip("later")'],
		state: 'skipped',
		errors: [],
	},
	{
		title: 'xfail(strict=True), a subtest passes, then the body fails as expected',
		lines: [
			'@pytest.mark.xfail(strict=True, reason="known")',
			'def test_case(subtests):',
			...PASSING_SUBTEST,
			'    assert 1 == 2',
		],
		state: 'failed',
		errors: [{ message: expect.stringContaining('[XPASS(strict)] known') }],
	},
]

/** Three cases a failing subtest has no part in, or that an xfail mark covers. */
const PASSING_CASES = [
	'def test_every_subtest_passes(subtests):',
	...PASSING_SUBTEST,
	'',
	'',
	'def test_only_a_skipped_subtest(subtests):',
	'    with subtests.test():',
	'        pytest.skip("later")',
	'',
	'',
	'@pytest.mark.xfail',
	'def test_xfail_over_a_failing_subtest(subtests):',
	...FAILING_SUBTEST,
]

describe('a pytest case with subtests', { timeout: PYTHON_RUN_CASE_TIMEOUT }, () => {
	it.each(FAILED_ROWS)('$title → $state', async ({ lines, conftest, state, errors }) => {
		const cases = await casesOf({ text: besideFile(lines), conftest })

		expect(cases).toMatchObject({
			test_case: { state, errors },
			test_beside: { state: 'failed' },
		})
	})

	it('a case parametrized 1, 2, 3 whose subtest fails for 2 only, no other case → passed, failed, passed', async () => {
		const cases = await casesOf({
			text: [
				'import pytest',
				'',
				'',
				'@pytest.mark.parametrize("value", [1, 2, 3])',
				'def test_case(value, subtests):',
				'    with subtests.test():',
				'        assert value != 2',
				'',
			].join('\n'),
		})

		expect(cases).toMatchObject({
			'test_case[1]': { state: 'passed', errors: [] },
			'test_case[2]': { state: 'failed', errors: ASSERTION },
			'test_case[3]': { state: 'passed', errors: [] },
		})
	})

	it('every subtest passes, only a skipped one, an xfail mark over a failing one → each passed, no error', async () => {
		const cases = await casesOf({ text: besideFile(PASSING_CASES) })

		expect(cases).toMatchObject({
			test_every_subtest_passes: { state: 'passed', errors: [] },
			test_only_a_skipped_subtest: { state: 'passed', errors: [] },
			test_xfail_over_a_failing_subtest: { state: 'passed', errors: [] },
			test_beside: { state: 'failed' },
		})
	})

	it("a body that fails once, then passes on a second attempt → passed, the first attempt's error kept", async () => {
		const cases = await casesOf({
			conftest: RERUN_CONFTEST_TEXT,
			text: besideFile([
				'ATTEMPTS = []',
				'',
				'',
				'@pytest.mark.again',
				'def test_case():',
				'    ATTEMPTS.append(1)',
				'    assert len(ATTEMPTS) > 1',
			]),
		})

		expect(cases).toMatchObject({
			test_case: { state: 'passed', errors: ASSERTION },
			test_beside: { state: 'failed' },
		})
	})

	it('a unittest method whose first subTest fails and second passes → failed, its AssertionError in an assertion', async () => {
		const cases = await casesOf({
			text: besideFile([
				'class TestBoth(unittest.TestCase):',
				'    def test_case(self):',
				'        with self.subTest(n=1):',
				'            assert 1 == 2',
				'        with self.subTest(n=2):',
				'            assert True',
			]),
		})

		expect(cases).toMatchObject({
			'TestBoth > test_case': {
				state: 'failed',
				errors: [{ name: 'AssertionError', inAssertion: true }],
			},
			test_beside: { state: 'failed' },
		})
	})
})
