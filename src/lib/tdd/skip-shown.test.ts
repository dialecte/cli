import { createVitestPackage } from '../../../test/scratch-vitest-package.ts'
import { NODE_RUN_CASE_TIMEOUT } from '../../../test/tdd-runners-node-workspace.constants.ts'
/**
 * `skipShown`: each reporter says which cases its runner skipped itself, from the runner's own word, never from the
 * state alone (a case under a hook that threw, or one never reached, also reads `skipped`). Every runner runs for
 * real, and each fixture holds a failed case that explains the exit, so the run answers its modules.
 */
import { createNodePackage } from '../../../test/tdd-runners-node-workspace.ts'
import { PYTHON_RUN_CASE_TIMEOUT } from '../../../test/tdd-runners-python-workspace.constants.ts'
import { createPythonPackage } from '../../../test/tdd-runners-python-workspace.ts'
import { runNodeCases } from './run-node-cases.ts'
import { runPytestCases } from './run-pytest-cases.ts'
import { runVitestCases } from './run-vitest-cases.ts'

import { describe, expect, it } from 'vitest'

import type { ReportedModule, TestRunFailure } from './tdd.types.ts'

const VITEST_TEST_TEXT = `import { beforeAll, describe, expect, it } from 'vitest'
it.skip('option', () => {})
it.skipIf(true)('true condition', () => {})
it.todo('todo')
it('call in the body', (context) => { context.skip() })
it('failing', () => { expect(1).toBe(2) })
describe('hook', () => {
	beforeAll(() => { throw new Error('setup broke') })
	it('plain', () => {})
})
`

const NODE_TEST_TEXT = `import assert from 'node:assert/strict'
import { before, describe, it } from 'node:test'
it('option', { skip: true }, () => {})
it('call then pass', (context) => { context.skip('no') })
it('call then fail', (context) => { context.skip('no'); assert.equal(1, 2) })
describe('hook', () => {
	before(() => { throw new Error('setup broke') })
	it('plain', () => {})
	it('option', { skip: true }, () => {})
})
`

const PYTEST_TEXT = `import pytest


@pytest.fixture
def broken_teardown():
    yield
    raise RuntimeError('teardown broke')


@pytest.mark.skipif(True, reason='r')
def test_true_condition():
    pass


def test_call():
    pytest.skip('no')


def test_teardown_fails(broken_teardown):
    pytest.skip('no')


@pytest.mark.xfail
def test_xfail_mark():
    assert 1 == 2


def test_xfail_call():
    pytest.xfail('no')


def test_stop():
    pytest.exit('stop', returncode=1)


def test_never_reached():
    pass
`

/** Each case of a run: its name, its state, and \`skipShown\` when the report holds it; a failed run as it is. */
function shownOf(result: ReportedModule[] | TestRunFailure): unknown {
	if ('failure' in result) return result
	return result.flatMap((module) =>
		module.cases.map((testCase) => ({
			name: testCase.name,
			state: testCase.state,
			...('skipShown' in testCase && { skipShown: testCase.skipShown }),
		})),
	)
}

describe('skipShown: the runner’s own word on a skip', () => {
	it('K1 vitest: it.skip, a true skipIf and it.todo → shown; not ctx.skip() nor a case under a throwing beforeAll', async () => {
		const root = createVitestPackage({ files: { 'src/skips.test.ts': VITEST_TEST_TEXT } })

		const result = await runVitestCases({ root, files: ['src/skips.test.ts'], filter: 'all' })

		expect(shownOf(result)).toEqual([
			{ name: 'option', state: 'skipped', skipShown: true },
			{ name: 'true condition', state: 'skipped', skipShown: true },
			{ name: 'todo', state: 'skipped', skipShown: true },
			{ name: 'call in the body', state: 'skipped' },
			{ name: 'failing', state: 'failed' },
			{ name: 'hook > plain', state: 'skipped' },
		])
	})

	it(
		'K2 node: { skip: true } and a t.skip() whose body passes → shown; not on a test:fail event nor under a throwing before',
		async () => {
			const root = createNodePackage({
				committed: {},
				written: { 'src/skips.test.ts': NODE_TEST_TEXT },
			})

			const result = await runNodeCases({ root, files: ['src/skips.test.ts'], filter: 'all' })

			expect(shownOf(result)).toEqual([
				{ name: 'option', state: 'skipped', skipShown: true },
				{ name: 'call then pass', state: 'skipped', skipShown: true },
				{ name: 'call then fail', state: 'skipped' },
				{ name: 'hook > plain', state: 'failed' },
				{ name: 'hook > option', state: 'skipped' },
			])
		},
		NODE_RUN_CASE_TIMEOUT,
	)

	it(
		'K3 pytest stopped by pytest.exit: a true skipif, pytest.skip(), one whose teardown fails → shown; not an expected failure, the case that stops nor one never reached',
		async () => {
			const root = createPythonPackage({
				committed: {},
				written: { 'tests/test_skips.py': PYTEST_TEXT },
			})

			const result = await runPytestCases({ root, files: ['tests/test_skips.py'], filter: 'all' })

			expect(shownOf(result)).toEqual([
				{ name: 'test_true_condition', state: 'skipped', skipShown: true },
				{ name: 'test_call', state: 'skipped', skipShown: true },
				{ name: 'test_teardown_fails', state: 'failed', skipShown: true },
				{ name: 'test_xfail_mark', state: 'skipped' },
				{ name: 'test_xfail_call', state: 'skipped' },
				{ name: 'test_stop', state: 'skipped' },
				{ name: 'test_never_reached', state: 'skipped' },
			])
		},
		PYTHON_RUN_CASE_TIMEOUT,
	)
})
