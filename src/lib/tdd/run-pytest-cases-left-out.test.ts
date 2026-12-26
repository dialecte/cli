/**
 * What a pytest run of a tdd command leaves out: a file a conftest ignores is not imported, so its error never
 * counts, and pytest-cov measures nothing.
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'

import {
	ADD_PYTEST_FILE,
	IGNORED_TEST_FILE,
	PYTHON_RUN_CASE_TIMEOUT,
	TRIVIAL_TEST_TEXT,
} from '../../../test/tdd-runners-python-workspace.constants.ts'
import { createPythonPackage } from '../../../test/tdd-runners-python-workspace.ts'
import { runPytestCases } from './run-pytest-cases.ts'

import { describe, expect, it } from 'vitest'

const IGNORING_CONFTEST_FILE = 'tests/conftest.py'
const IGNORING_CONFTEST_TEXT = 'collect_ignore = ["test_ignored.py"]\n'

/** A file that says it was imported, then does not import. */
const BROKEN_TEST_TEXT = [
	'import pathlib',
	'',
	'pathlib.Path(__file__).parent.parent.joinpath("imported.txt").write_text("")',
	'',
	'import missing_module_of_the_ignored_file',
	'',
].join('\n')

const SKIPPED_TEST_FILE = 'tests/test_skipped.py'
const IMPORTORSKIP_TEST_TEXT =
	'import pytest\n\npytest.importorskip("missing_module_of_the_skipped_file")\n'
const MODULE_SKIP_TEST_TEXT = 'import pytest\n\npytest.skip("off", allow_module_level=True)\n'

const MEASURING_TOML_TEXT = [
	'[tool.pytest.ini_options]',
	'pythonpath = ["."]',
	'testpaths = ["tests"]',
	'addopts = "-p no:pytest_cov -p measuring_plugin --cov=. --cov-fail-under=80"',
	'',
].join('\n')

/** A plugin shaped as pytest-cov: it measures only when `cov_source` is not empty, and then fails the run. */
const MEASURING_PLUGIN_TEXT = [
	'import pathlib',
	'',
	'import pytest',
	'',
	'',
	'def pytest_addoption(parser):',
	'    group = parser.getgroup("cov")',
	'    group.addoption("--cov", action="append", default=[], nargs="?", const=True, dest="cov_source")',
	'    group.addoption("--cov-fail-under", action="store", type=float, dest="cov_fail_under")',
	'',
	'',
	'@pytest.hookimpl(tryfirst=True)',
	'def pytest_load_initial_conftests(early_config, parser, args):',
	'    if early_config.known_args_namespace.cov_source:',
	'        early_config.pluginmanager.register(Measuring(), "measuring")',
	'',
	'',
	'class Measuring:',
	'    @pytest.hookimpl(hookwrapper=True)',
	'    def pytest_runtestloop(self, session):',
	'        yield',
	'        pathlib.Path(__file__).with_name("coverage.txt").write_text("")',
	'        session.testsfailed += 1',
	'',
].join('\n')

describe('runPytestCases leaves out', { timeout: PYTHON_RUN_CASE_TIMEOUT }, () => {
	const IGNORED: Record<string, { filter: 'all' | 'collect'; state: string }> = {
		'a run, a named file a conftest ignores that does not import → not imported, only the other file':
			{
				filter: 'all',
				state: 'passed',
			},
		'a collect, a named file a conftest ignores that does not import → not imported, only the other file':
			{ filter: 'collect', state: 'skipped' },
	}

	for (const [name, row] of Object.entries(IGNORED))
		it(name, async () => {
			const root = createPythonPackage({
				written: {
					[IGNORING_CONFTEST_FILE]: IGNORING_CONFTEST_TEXT,
					[IGNORED_TEST_FILE]: BROKEN_TEST_TEXT,
					[ADD_PYTEST_FILE]: TRIVIAL_TEST_TEXT,
				},
			})

			await expect(
				runPytestCases({ root, files: [IGNORED_TEST_FILE, ADD_PYTEST_FILE], filter: row.filter }),
			).resolves.toMatchObject([
				{
					file: expect.stringMatching(/tests\/test_add\.py$/),
					cases: [{ name: 'test_one', state: row.state }],
				},
			])
			expect(existsSync(join(root, 'imported.txt'))).toBe(false)
		})

	it('addopts asking a pytest-cov shaped plugin for a threshold → the case passes and nothing is measured', async () => {
		const root = createPythonPackage({
			written: {
				'pyproject.toml': MEASURING_TOML_TEXT,
				'measuring_plugin.py': MEASURING_PLUGIN_TEXT,
				[ADD_PYTEST_FILE]: TRIVIAL_TEST_TEXT,
			},
		})

		await expect(
			runPytestCases({ root, files: [ADD_PYTEST_FILE], filter: 'all' }),
		).resolves.toMatchObject([{ cases: [{ name: 'test_one', state: 'passed' }] }])
		expect(existsSync(join(root, 'coverage.txt'))).toBe(false)
	})

	const SKIPPED: Record<string, { text: string; filter: 'all' | 'collect'; state: string }> = {
		'a run, a named module that imports a missing module with importorskip → no case, no error, the other file passes':
			{ text: IMPORTORSKIP_TEST_TEXT, filter: 'all', state: 'passed' },
		'a run, a named module that skips itself at module level → no case, no error, the other file passes':
			{ text: MODULE_SKIP_TEST_TEXT, filter: 'all', state: 'passed' },
		'a collect, a named module that skips itself at module level → no case, no error, the other file listed':
			{ text: MODULE_SKIP_TEST_TEXT, filter: 'collect', state: 'skipped' },
	}

	for (const [name, row] of Object.entries(SKIPPED))
		it(name, async () => {
			const root = createPythonPackage({
				written: { [ADD_PYTEST_FILE]: TRIVIAL_TEST_TEXT, [SKIPPED_TEST_FILE]: row.text },
			})

			await expect(
				runPytestCases({ root, files: [ADD_PYTEST_FILE, SKIPPED_TEST_FILE], filter: row.filter }),
			).resolves.toMatchObject([
				{
					file: expect.stringMatching(/tests\/test_add\.py$/),
					cases: [{ name: 'test_one', state: row.state }],
				},
				{ file: expect.stringMatching(/tests\/test_skipped\.py$/), errors: [], cases: [] },
			])
		})
})
