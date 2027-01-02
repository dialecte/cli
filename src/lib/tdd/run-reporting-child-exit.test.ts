/**
 * The runner's process is judged on its exit as well as on its report: a report is not enough when the process
 * ended non-zero for no reported failure, or by a signal.
 */
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { NODE_RUN_CASE_TIMEOUT } from '../../../test/tdd-runners-node-workspace.constants.ts'
import { createNodePackage } from '../../../test/tdd-runners-node-workspace.ts'
import {
	ADD_PYTEST_FILE,
	PYTHON_RUN_CASE_TIMEOUT,
	TRIVIAL_TEST_TEXT,
} from '../../../test/tdd-runners-python-workspace.constants.ts'
import { createPythonPackage } from '../../../test/tdd-runners-python-workspace.ts'
import { runNodeCases } from './run-node-cases.ts'
import { runPytestCases } from './run-pytest-cases.ts'
import { runReportingChild } from './run-reporting-child.ts'

import { describe, expect, it, vi } from 'vitest'

const FAILED_REPORT = JSON.stringify([
	{
		file: '/package/src/add.test.ts',
		runner: 'vitest',
		errors: [],
		cases: [{ name: 'bad', state: 'failed', project: '', errors: [] }],
	},
])

/** A runner's process that writes `report` where the cli reads it, then runs `ending`. */
function runChildWriting(params: { report: string; ending: string }) {
	const script = `require('node:fs').writeFileSync(process.env.DIALECTE_TDD_REPORT, ${JSON.stringify(params.report)})\n${params.ending}`
	return runReportingChild({
		runner: 'vitest',
		command: process.execPath,
		args: ['-e', script],
		environment: {},
		run: { root: temporaryFolder('dialecte-runner-exit-'), files: [], filter: 'all' },
	})
}

describe('runReportingChild judges the exit', () => {
	it('a child that writes an empty report, prints why and ends with 1 → the failure with what it printed', async () => {
		await expect(
			runChildWriting({ report: '[]', ending: "console.log('why')\nprocess.exitCode = 1" }),
		).resolves.toEqual({
			failure: 'vitest ended with exit 1, which no failed case and no unloaded file explains:',
			tail: ['why'],
		})
	})

	it('a child that writes a report holding a failed case, then is ended by a signal → ended by a signal', async () => {
		await expect(
			runChildWriting({
				report: FAILED_REPORT,
				ending: "process.kill(process.pid, 'SIGKILL')\nsetInterval(() => {}, 1000)",
			}),
		).resolves.toMatchObject({ failure: 'vitest was ended by a signal:' })
	})

	it('a child ended by a signal while it writes its report → ended by a signal', async () => {
		await expect(
			runChildWriting({
				report: '[{"file":',
				ending: "process.kill(process.pid, 'SIGKILL')\nsetInterval(() => {}, 1000)",
			}),
		).resolves.toEqual({ failure: 'vitest was ended by a signal:', tail: [] })
	})

	it('a child ended by a signal after a whole report → the failed case kept in the tail', async () => {
		await expect(
			runChildWriting({
				report: FAILED_REPORT,
				ending: "process.kill(process.pid, 'SIGKILL')\nsetInterval(() => {}, 1000)",
			}),
		).resolves.toEqual({
			failure: 'vitest was ended by a signal:',
			tail: ['failed: /package/src/add.test.ts > bad'],
		})
	})
})

describe('runReportingChild tells how each process ended', () => {
	const KILL = "process.kill(process.pid, 'SIGKILL')\nsetInterval(() => {}, 1000)"
	const FILES = ['src/add.test.ts']

	it.each([
		{ end: 'reported', report: '[]', ending: 'process.exitCode = 0' },
		{ end: 'failed', report: '[]', ending: 'process.exitCode = 1' },
		{ end: 'signal', report: FAILED_REPORT, ending: KILL },
	])('onRunnerEnd is called once, with $end', async ({ end, report, ending }) => {
		const onRunnerEnd = vi.fn()
		const run = {
			root: temporaryFolder('dialecte-runner-exit-'),
			files: FILES,
			filter: 'all' as const,
			onRunnerEnd,
		}
		const script = `require('node:fs').writeFileSync(process.env.DIALECTE_TDD_REPORT, ${JSON.stringify(report)})\n${ending}`

		await runReportingChild({
			runner: 'vitest',
			command: process.execPath,
			args: ['-e', script],
			environment: {},
			run,
		})

		expect(onRunnerEnd.mock.calls).toEqual([[{ files: FILES, end, modules: JSON.parse(report) }]])
	})
})

describe('the runners refuse an exit no case explains', () => {
	it(
		'node, a passing case that sets the exit code → unexplained',
		{ timeout: NODE_RUN_CASE_TIMEOUT },
		async () => {
			const root = createNodePackage({
				written: {
					'src/exit.test.ts':
						"import { it } from 'node:test'\nit('passes', () => {\n\tprocess.exitCode = 3\n})\n",
				},
			})

			await expect(
				runNodeCases({ root, files: ['src/exit.test.ts'], filter: 'all' }),
			).resolves.toMatchObject({
				failure: 'node ended with exit 1, which no failed case and no unloaded file explains:',
			})
		},
	)

	it(
		'pytest, a passing case under a conftest that sets the exit status → unexplained',
		{ timeout: PYTHON_RUN_CASE_TIMEOUT },
		async () => {
			const root = createPythonPackage({
				written: {
					'tests/conftest.py':
						'def pytest_sessionfinish(session, exitstatus):\n    session.exitstatus = 1\n',
					[ADD_PYTEST_FILE]: TRIVIAL_TEST_TEXT,
				},
			})

			await expect(
				runPytestCases({ root, files: [ADD_PYTEST_FILE], filter: 'all' }),
			).resolves.toMatchObject({
				failure: 'pytest ended with exit 1, which no failed case and no unloaded file explains:',
			})
		},
	)
})
