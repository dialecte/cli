/** The test files, production modules and expected lines of `tdd green` on a run that failed as a whole. */

/** Makes the `beforeAll` of a fixture throw. */
export const BREAK_VARIABLE = 'TDD_FAILED_RUN_BREAK'
/** Fails the one case of a fixture that reads it, on its assertion. */
export const FAIL_VARIABLE = 'TDD_FAILED_RUN_FAIL'
/** The condition under which the `gated` case runs. */
export const GATED_VARIABLE = 'TDD_FAILED_RUN_X'
/** Makes a pytest or node fixture skip, stop or break. */
export const SWITCH_VARIABLE = 'TDD_FAILED_RUN_SWITCH'

export const TEST_FILE = 'src/calc.test.ts'
export const MOVED_FILE = 'src/moved.test.ts'
export const NODE_FILE = 'src/node.test.ts'

export const CALC_STUB =
	"export function add(left: number, right: number): number {\n\treturn left + right\n}\nexport function twice(value: number): number {\n\tthrow new Error('not implemented: twice')\n}\n"
export const CALC =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\nexport function twice(value: number): number {\n\treturn value * 2\n}\n'

const HOOK = `beforeAll(() => { if (process.env.${BREAK_VARIABLE}) throw new Error('setup broke') })`
const A_CASE = "it('a', () => { expect(add(1, 2)).toBe(3) })"
const SKIPPED_A_CASE = "it.skip('a', () => { expect(add(1, 2)).toBe(3) })"
const B_CASE = "it('b', () => { expect(twice(2)).toBe(4) })"
const GATED_CASE = `it.skipIf(!process.env.${GATED_VARIABLE})('gated', () => { expect(add(2, 3)).toBe(5) })`

function calcTestDocument(lines: readonly string[]): string {
	return [
		"import { add, twice } from './calc.ts'",
		"import { beforeAll, describe, expect, it } from 'vitest'",
		...lines,
		'',
	].join('\n')
}

/** `a` alone, then `b` added by the change. */
export const PAIR_BASE_TEST = calcTestDocument([HOOK, A_CASE])
export const PAIR_TEST = calcTestDocument([HOOK, A_CASE, B_CASE])
export const SKIPPED_PAIR_TEST = calcTestDocument([HOOK, SKIPPED_A_CASE, B_CASE])
export const GATED_TEST = calcTestDocument([HOOK, A_CASE, GATED_CASE])

const HOOKED_CASES = ["describe('hook', () => {", `\t${HOOK}`, `\t${A_CASE}`]
const OUTSIDE_CASE = `it('c', () => { expect(process.env.${FAIL_VARIABLE} ? 0 : 1).toBe(1) })`
export const HOOKED_BASE_TEST = calcTestDocument([...HOOKED_CASES, '})', OUTSIDE_CASE])
export const HOOKED_TEST = calcTestDocument([...HOOKED_CASES, `\t${B_CASE}`, '})', OUTSIDE_CASE])

export const NODE_TEST = [
	"import assert from 'node:assert/strict'",
	"import { it } from 'node:test'",
	"import { twice } from './calc.ts'",
	`it('n', () => { assert.equal(twice(3), 6); if (process.env.${SWITCH_VARIABLE}) process.exitCode = 3 })`,
	'',
].join('\n')

export const SKIP_THEN_FAIL_TEST = [
	"import assert from 'node:assert/strict'",
	"import { it } from 'node:test'",
	"import { twice } from './calc.ts'",
	`it('x', (context) => { if (process.env.${SWITCH_VARIABLE}) context.skip('no'); assert.equal(twice(2), 4) })`,
	`it('late', () => { assert.equal(twice(0), 0); if (process.env.${SWITCH_VARIABLE}) setTimeout(() => { throw new Error('late') }, 20) })`,
	'',
].join('\n')

/** `beforeAll` calls `ready`, which the stub and the implementation hold alike. */
export const READY = 'export function ready(): void {}\n'
export const BROKEN_READY = "export function ready(): void {\n\tthrow new Error('broke')\n}\n"
export const FIRST_STUB =
	"export function f(): number {\n\tthrow new Error('not implemented: f')\n}\n"
export const FIRST = 'export function f(): number {\n\treturn 1\n}\n'
export const SECOND_STUB =
	"export function g(): number {\n\tthrow new Error('not implemented: g')\n}\n"
export const SECOND = 'export function g(): number {\n\treturn 2\n}\n'
export const TWO_MODULES_TEST = [
	"import { f, ready } from './f.ts'",
	"import { g } from './g.ts'",
	"import { beforeAll, expect, it } from 'vitest'",
	'beforeAll(() => { ready() })',
	"it('A', () => { expect(f()).toBe(1) })",
	"it('B', () => { expect(g()).toBe(2) })",
	'',
].join('\n')

export const PYTEST_FILE = 'tests/test_cases.py'
export const PYTEST_TEXT = `import os

import pytest


def switched():
    return os.environ.get('${SWITCH_VARIABLE}') is not None


@pytest.fixture
def broken_teardown():
    yield
    if switched():
        raise RuntimeError('teardown broke')


@pytest.mark.skipif(switched(), reason='r')
def test_true_condition():
    assert True


def test_call():
    if switched():
        pytest.skip('no')


def test_teardown_fails(broken_teardown):
    if switched():
        pytest.skip('no')


@pytest.mark.xfail
def test_xfail():
    assert not switched()


def test_stop():
    if switched():
        pytest.exit('stop', returncode=3)


def test_never_reached():
    assert True
`

export const UNEXPLAINED =
	'tdd green: vitest ended with exit 1, which no failed case and no unloaded file explains:'
export const OUTSIDE_CASES = 'tdd green: vitest ended with exit 1, with an error outside its cases:'
export const NODE_UNEXPLAINED =
	'tdd green: node ended with exit 1, which no failed case and no unloaded file explains:'

export const FAILED_REASON = 'its green run failed as a whole'
export const STOPPED_REASON = 'it failed in a green run that was stopped'

export function failedRunLine(count: number): string {
	return `refused  ${count} closed case(s) recorded as refused: this run failed; once it is fixed, run dialecte tdd green again`
}

export function stoppedLine(count: number): string {
	return `refused  ${count} closed case(s) recorded as refused: they failed before this run was stopped; run dialecte tdd green again`
}
