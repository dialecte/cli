/** The files and texts of the scratch python packages of the ledger-package tests. */
import { ADD_ONE_PYTEST_TEXT, ADD_PYTEST_FILE } from './tdd-runners-python-workspace.constants.ts'

export const CASE_ONE = `${ADD_PYTEST_FILE}::test_one`
export const CASE_TWO = `${ADD_PYTEST_FILE}::test_two`
export const B_FILE = 'tests/test_b.py'
export const CASE_B = `${B_FILE}::test_b`
/** Code no lot ever had: `add` answers nothing, or nothing only for a left of 1. */
export const NONE_TEXT = 'def add(left, right):\n    return None\n'
export const NARROW_TEXT = 'def add(left, right):\n    return None if left == 1 else left + right\n'
export const TWICE_STUB_TEXT = 'def twice(x):\n    return x\n'
export const TWICE_TEXT = 'def twice(x):\n    return x * 2\n'
export const TWO_CASES_TEXT = `from twice import twice\n${ADD_ONE_PYTEST_TEXT}\n\ndef test_two():\n    assert twice(2) == 4\n`
export const OTHER_CALL_TEXT = ADD_ONE_PYTEST_TEXT.replace('add(1, 2) == 3', 'add(2, 2) == 4')
export const EDITED_CALL_TEXT = `${ADD_ONE_PYTEST_TEXT}    assert add(2, 2) == 4\n`
export const VITEST_MANIFEST = { devDependencies: { vitest: '^4' } }
export const GREEN_SUMMARY = 'tdd green: 1 green, 0 unchanged, 0 refused'
/** The way out a refusal prints, word for word. */
export const PROVE_ANEW =
	'change the code to a content it never had, so that this case fails and the cases already proven here still pass (or move their test files out for this run), and run tdd red; put the code back, and any test file you moved out, with one more line (an empty one will do) in each code file you changed, and run tdd green; take those lines out, and run tdd green again. When the code is in another package, put the line in a production file of this one instead, keep it, and stop after the first tdd green'
