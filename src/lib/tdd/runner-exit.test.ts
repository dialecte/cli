/**
 * A run's exit is judged with its report: an exit that says "failed" while the report holds no failed case and no
 * file that could not load is a failed run, shown with why.
 */
import { exitFailureOf } from './runner-exit.ts'

import { describe, expect, it } from 'vitest'

import type {
	OutsideError,
	ReportedCase,
	ReportedError,
	ReportedModule,
	TestRunner,
} from './tdd.types.ts'

const FILE = '/package/src/add.test.ts'
const OTHER_FILE = '/package/src/sub.test.ts'

/** An error whose first frame is line 3 of `file`. */
function errorOf(params: { message: string; file?: string }): ReportedError {
	const file = params.file ?? FILE
	return { name: 'Error', message: params.message, frames: [{ file, line: 3, column: 1 }] }
}

function passed(project = ''): ReportedCase {
	return { name: 'good', state: 'passed', project, errors: [] }
}

function failed(message = 'expected 1 to be 2'): ReportedCase {
	return { name: 'bad', state: 'failed', project: '', errors: [errorOf({ message })] }
}

function moduleOf(parts: Partial<ReportedModule> = {}): ReportedModule {
	return { file: FILE, runner: 'vitest', errors: [], cases: [passed()], ...parts }
}

function outside(params: { where?: string; message?: string } = {}): OutsideError {
	return {
		where: params.where ?? `${FILE} > s`,
		error: errorOf({ message: params.message ?? 'suite after' }),
	}
}

/** A failed case and, beside it, a suite's outside error. */
const FAILED_AND_OUTSIDE = [moduleOf({ cases: [failed()], outsideErrors: [outside()] })]

const FAILED_AND_OUTSIDE_TAIL = [
	`${FILE} > s: Error: suite after (${FILE}:3)`,
	`failed: ${FILE} > bad: expected 1 to be 2`,
	'why',
]

/** Two unhandled errors of a run, as each of its modules holds them. */
const UNHANDLED = ['floating', 'drifting'].map((message) =>
	outside({ where: 'Unhandled Rejection', message }),
)

type Judged = { runner: TestRunner; exit: number | null; report: unknown; refuses?: boolean }

function judge(params: Judged) {
	return exitFailureOf({
		runner: params.runner,
		exit: params.exit,
		report: params.report,
		tail: ['why'],
		refusesOutsideErrors: params.refuses === true,
	})
}

const EXPLAINED: Record<string, Judged> = {
	'vitest 0, a passed case → nothing': { runner: 'vitest', exit: 0, report: [moduleOf()] },
	'vitest 0, a failed case → nothing': {
		runner: 'vitest',
		exit: 0,
		report: [moduleOf({ cases: [failed()] })],
	},
	'vitest 1, a failed case → nothing': {
		runner: 'vitest',
		exit: 1,
		report: [moduleOf({ cases: [failed()] })],
	},
	'vitest 1, a file with an error and no case → nothing': {
		runner: 'vitest',
		exit: 1,
		report: [moduleOf({ errors: [errorOf({ message: 'no import' })], cases: [] })],
	},
	'vitest 1, a failed case beside an outside error, not refusing → nothing': {
		runner: 'vitest',
		exit: 1,
		report: [moduleOf({ cases: [failed()], outsideErrors: [outside()] })],
	},
	'vitest 1, a failed case, refusing, no outside error → nothing': {
		runner: 'vitest',
		exit: 1,
		report: [moduleOf({ cases: [failed()] })],
		refuses: true,
	},
	'vitest 1, a failed case beside a file that did not load, refusing → nothing': {
		runner: 'vitest',
		exit: 1,
		report: [
			moduleOf({ cases: [failed()] }),
			moduleOf({
				file: OTHER_FILE,
				errors: [errorOf({ message: 'no import', file: OTHER_FILE })],
				cases: [],
			}),
		],
		refuses: true,
	},
	'vitest 0, an outside error, refusing → nothing': {
		runner: 'vitest',
		exit: 0,
		report: [moduleOf({ outsideErrors: [outside()] })],
		refuses: true,
	},
	'node 0, a passed case → nothing': {
		runner: 'node',
		exit: 0,
		report: [moduleOf({ runner: 'node' })],
	},
	'pytest 0, a passed case → nothing': {
		runner: 'pytest',
		exit: 0,
		report: [moduleOf({ runner: 'pytest' })],
	},
	'pytest 5, a file with no case → nothing': {
		runner: 'pytest',
		exit: 5,
		report: [moduleOf({ runner: 'pytest', cases: [] })],
	},
	'pytest 5, no file → nothing': { runner: 'pytest', exit: 5, report: [] },
	'vitest 0, a report that is no list → nothing': {
		runner: 'vitest',
		exit: 0,
		report: { projects: [] },
	},
}

function unexplained(runner: TestRunner): string {
	return `${runner} ended with exit 1, which no failed case and no unloaded file explains:`
}

function otherExit(params: { runner: TestRunner; exit: number }): string {
	return `${params.runner} ended with exit ${params.exit}, which is not its exit for failed tests:`
}

const OUTSIDE_ITS_CASES = 'vitest ended with exit 1, with an error outside its cases:'

const REFUSED: Record<string, Judged & { failure: string }> = {
	'vitest 1, a passed case → unexplained': {
		runner: 'vitest',
		exit: 1,
		report: [moduleOf()],
		failure: unexplained('vitest'),
	},
	'vitest 1, no file → unexplained': {
		runner: 'vitest',
		exit: 1,
		report: [],
		failure: unexplained('vitest'),
	},
	'node 1, a file error beside a passed case → unexplained': {
		runner: 'node',
		exit: 1,
		report: [moduleOf({ runner: 'node', errors: [errorOf({ message: 'late' })] })],
		failure: unexplained('node'),
	},
	'vitest 1, a report that is no list → unexplained': {
		runner: 'vitest',
		exit: 1,
		report: { projects: [] },
		failure: unexplained('vitest'),
	},
	'vitest 1, no failed case, an outside error, refusing → unexplained': {
		runner: 'vitest',
		exit: 1,
		report: [moduleOf({ outsideErrors: [outside()] })],
		refuses: true,
		failure: unexplained('vitest'),
	},
	'vitest 5, no file → another exit': {
		runner: 'vitest',
		exit: 5,
		report: [],
		failure: otherExit({ runner: 'vitest', exit: 5 }),
	},
	'node 5, no file → another exit': {
		runner: 'node',
		exit: 5,
		report: [],
		failure: otherExit({ runner: 'node', exit: 5 }),
	},
	'vitest 130, a failed case → another exit': {
		runner: 'vitest',
		exit: 130,
		report: [moduleOf({ cases: [failed()] })],
		failure: otherExit({ runner: 'vitest', exit: 130 }),
	},
	'pytest 2, a failed case → another exit': {
		runner: 'pytest',
		exit: 2,
		report: [moduleOf({ runner: 'pytest', cases: [failed()] })],
		failure: otherExit({ runner: 'pytest', exit: 2 }),
	},
	'a signal, a failed case → ended by a signal': {
		runner: 'vitest',
		exit: null,
		report: [moduleOf({ cases: [failed()] })],
		failure: 'vitest was ended by a signal:',
	},
	'vitest 1, a failed case beside an outside error, refusing → outside its cases': {
		runner: 'vitest',
		exit: 1,
		report: [moduleOf({ cases: [failed()], outsideErrors: [outside()] })],
		refuses: true,
		failure: OUTSIDE_ITS_CASES,
	},
	'vitest 1, a failed case beside a file error of its own file, refusing → outside its cases': {
		runner: 'vitest',
		exit: 1,
		report: [moduleOf({ cases: [failed()], errors: [errorOf({ message: 'file after' })] })],
		refuses: true,
		failure: OUTSIDE_ITS_CASES,
	},
}

type Tail = { exit?: number | null; report: ReportedModule[]; refuses?: boolean; tail: string[] }

const TAILS: Record<string, Tail> = {
	"a suite's outside error of two frames → its line at the first frame, then the runner's own": {
		report: [
			moduleOf({
				outsideErrors: [
					{
						where: `${FILE} > s`,
						error: {
							name: 'Error',
							message: 'suite after',
							frames: [
								{ file: FILE, line: 3, column: 1 },
								{ file: OTHER_FILE, line: 9, column: 1 },
							],
						},
					},
				],
			}),
		],
		tail: [`${FILE} > s: Error: suite after (${FILE}:3)`, 'why'],
	},
	"a file's error beside a passed case of a project → the file and the project": {
		report: [
			moduleOf({ errors: [errorOf({ message: 'file after' })], cases: [passed('browser')] }),
		],
		tail: [`${FILE} [browser]: Error: file after (${FILE}:3)`, 'why'],
	},
	"a file's error beside a passed case of no project → the file alone": {
		report: [moduleOf({ errors: [errorOf({ message: 'file after' })] })],
		tail: [`${FILE}: Error: file after (${FILE}:3)`, 'why'],
	},
	'one unhandled error in two modules → said once': {
		report: [
			moduleOf({ outsideErrors: [outside({ where: 'Unhandled Rejection', message: 'floating' })] }),
			moduleOf({
				file: OTHER_FILE,
				outsideErrors: [outside({ where: 'Unhandled Rejection', message: 'floating' })],
			}),
		],
		tail: [`Unhandled Rejection: Error: floating (${FILE}:3)`, 'why'],
	},
	'two different unhandled errors in both of two modules → each said once': {
		report: [
			moduleOf({ outsideErrors: UNHANDLED }),
			moduleOf({ file: OTHER_FILE, outsideErrors: UNHANDLED }),
		],
		tail: [
			`Unhandled Rejection: Error: floating (${FILE}:3)`,
			`Unhandled Rejection: Error: drifting (${FILE}:3)`,
			'why',
		],
	},
	"exit 130, a failed case and an outside error → the outside line, the failed case, the runner's own":
		{ exit: 130, report: FAILED_AND_OUTSIDE, tail: FAILED_AND_OUTSIDE_TAIL },
	"a signal, a failed case and an outside error → the outside line, the failed case, the runner's own":
		{ exit: null, report: FAILED_AND_OUTSIDE, tail: FAILED_AND_OUTSIDE_TAIL },
	'two different errors of one suite → a line each': {
		report: [moduleOf({ outsideErrors: [outside(), outside({ message: 'suite before' })] })],
		tail: [
			`${FILE} > s: Error: suite after (${FILE}:3)`,
			`${FILE} > s: Error: suite before (${FILE}:3)`,
			'why',
		],
	},
	'an error with no name, no frame and two message lines → the first line alone': {
		report: [
			moduleOf({
				outsideErrors: [{ where: `${FILE} > s`, error: { message: 'one\ntwo', frames: [] } }],
			}),
		],
		tail: [`${FILE} > s: one`, 'why'],
	},
	"a failed case before an outside error, refusing → the outside line, the failed case, the runner's own":
		{
			report: [
				moduleOf({ cases: [failed('expected 1 to be 2\nat the second line')] }),
				moduleOf({
					file: OTHER_FILE,
					outsideErrors: [
						{
							where: `${OTHER_FILE} > s`,
							error: errorOf({ message: 'suite after', file: OTHER_FILE }),
						},
					],
				}),
			],
			refuses: true,
			tail: [
				`${OTHER_FILE} > s: Error: suite after (${OTHER_FILE}:3)`,
				`failed: ${FILE} > bad: expected 1 to be 2`,
				'why',
			],
		},
}

describe('exitFailureOf answers nothing for a clean or explained exit', () => {
	for (const [name, row] of Object.entries(EXPLAINED))
		it(name, () => {
			expect(judge(row)).toBeUndefined()
		})
})

describe('exitFailureOf says why a run is failed', () => {
	for (const [name, row] of Object.entries(REFUSED))
		it(name, () => {
			expect(judge(row)).toMatchObject({ failure: row.failure })
		})
})

describe('exitFailureOf shows what the runner did not say', () => {
	for (const [name, row] of Object.entries(TAILS))
		it(name, () => {
			expect(judge({ runner: 'vitest', exit: 1, ...row })?.tail).toEqual(row.tail)
		})
})
