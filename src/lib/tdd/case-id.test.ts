/**
 * One case id: a written `<file>::<name>[ [project]]` resolves to the cases it names whole, or names none and gets the
 * nearest whole ids, a cut id's own case first.
 */
import { writeFiles } from '../../../test/scratch-repository.ts'
import { createVitestPackage } from '../../../test/scratch-vitest-package.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { runGate } from '../../commands/gate.ts'
import { runTdd } from '../../commands/tdd.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { shellWord } from '../shell-quote.ts'
import { CASE_ID_AMBIGUOUS } from './case-id.constants.ts'
import { caseIdRefusalOf, caseLabel, nearestCaseIds, resolveCaseId } from './case-id.ts'
import * as caseId from './case-id.ts'

import { describe, expect, it } from 'vitest'

import type { CaseIdProjects, CaseIdResolution, TestCaseId } from './tdd.types.ts'

const PLAIN: TestCaseId = { file: 'src/a.test.ts', name: 'adds two numbers', project: '' }
const QUOTED: TestCaseId = { file: 'src/a.test.ts', name: "it's quoted", project: '' }
const LONG: TestCaseId = { file: 'src/a.test.ts', name: `rows > '${'a'.repeat(60)}'`, project: '' }
/** Holds the first piece of PAIR's cut id, not the second. */
const PAIR_DECOY: TestCaseId = {
	file: 'src/a.test.ts',
	name: `pair > '${'b'.repeat(80)}' and '${'z'.repeat(80)}'`,
	project: '',
}
const PAIR: TestCaseId = {
	file: 'src/a.test.ts',
	name: `pair > '${'b'.repeat(80)}' and '${'c'.repeat(80)}'`,
	project: '',
}
/** Holds the piece of NODE_LONG's cut id, in another project, listed first and nearer the cut. */
const BROWSER_LONG: TestCaseId = {
	file: 'src/d.test.ts',
	name: `rows > '${'d'.repeat(50)}'`,
	project: 'browser',
}
const NODE_LONG: TestCaseId = {
	file: 'src/d.test.ts',
	name: `rows > '${'d'.repeat(60)}'`,
	project: 'node',
}
const SHARED_NODE: TestCaseId = { file: 'src/b.test.ts', name: 'shared', project: 'node' }
const SHARED_BROWSER: TestCaseId = { file: 'src/b.test.ts', name: 'shared', project: 'browser' }
const SEPARATED: TestCaseId = { file: 'src/c.test.ts', name: 'a::b', project: '' }
const BRACKETED: TestCaseId = { file: 'src/c.test.ts', name: 'ends [x]', project: '' }
const QUOTED_NODE: TestCaseId = { file: 'src/e.test.ts', name: "it's here", project: 'node' }

/** The known cases, in the order a run lists them: ambiguous labels and every-project cases keep it. */
const KNOWN: readonly TestCaseId[] = [
	PLAIN,
	QUOTED,
	LONG,
	PAIR_DECOY,
	PAIR,
	BROWSER_LONG,
	NODE_LONG,
	SHARED_NODE,
	SHARED_BROWSER,
	SEPARATED,
	BRACKETED,
	QUOTED_NODE,
]

/** What vitest 4 prints for a `$` field cut at its default threshold: the quote, 37 characters, an ellipsis, the quote. */
function cutField(character: string): string {
	return `'${character.repeat(37)}…'`
}

describe('resolveCaseId: the cases a whole id names', () => {
	const CASES: Record<
		string,
		{ written: string; projects: CaseIdProjects; resolution: CaseIdResolution }
	> = {
		'an exact label → its case': {
			written: 'src/a.test.ts::adds two numbers',
			projects: 'exact',
			resolution: { cases: [PLAIN] },
		},
		'curly quotes against the straight ones of the title → its case, the canonical one': {
			written: 'src/a.test.ts::it\u{2019}s quoted',
			projects: 'exact',
			resolution: { cases: [QUOTED] },
		},
		'curly quotes and a project suffix → the case of that project': {
			written: 'src/e.test.ts::it\u{2019}s here [node]',
			projects: 'exact',
			resolution: { cases: [QUOTED_NODE] },
		},
		'no suffix under exact, one project runs it → its case': {
			written: `src/d.test.ts::rows > '${'d'.repeat(60)}'`,
			projects: 'exact',
			resolution: { cases: [NODE_LONG] },
		},
		'no suffix under exact, two projects run it → ambiguous, both labels in known order': {
			written: 'src/b.test.ts::shared',
			projects: 'exact',
			resolution: { ambiguous: [caseLabel(SHARED_NODE), caseLabel(SHARED_BROWSER)] },
		},
		'no suffix under every, two projects run it → the case of each, in known order': {
			written: 'src/b.test.ts::shared',
			projects: 'every',
			resolution: { cases: [SHARED_NODE, SHARED_BROWSER] },
		},
		'a suffix naming one of the projects → that project case': {
			written: 'src/b.test.ts::shared [browser]',
			projects: 'exact',
			resolution: { cases: [SHARED_BROWSER] },
		},
		'a name holding :: → resolved by its whole label': {
			written: 'src/c.test.ts::a::b',
			projects: 'exact',
			resolution: { cases: [SEPARATED] },
		},
		'a name ending in a literal [x] → resolved by its whole label, not read as a project': {
			written: 'src/c.test.ts::ends [x]',
			projects: 'exact',
			resolution: { cases: [BRACKETED] },
		},
	}

	for (const [name, row] of Object.entries(CASES))
		it(name, () => {
			expect(resolveCaseId({ written: row.written, known: KNOWN, projects: row.projects })).toEqual(
				row.resolution,
			)
		})
})

/** The first nearest id of an unknown resolution; false when it resolved. */
function firstNearestOf(resolution: CaseIdResolution): string | undefined | false {
	return 'unknown' in resolution && resolution.unknown.nearest[0]
}

describe('resolveCaseId: an id naming no case → unknown, the nearest whole id first', () => {
	const CASES: Record<string, { written: string; first: string | undefined }> = {
		'a cut id of one field → its whole id first': {
			written: `src/a.test.ts::rows > ${cutField('a')}`,
			first: caseLabel(LONG),
		},
		'a cut id of two fields → its whole id first': {
			written: `src/a.test.ts::pair > ${cutField('b')} and ${cutField('c')}`,
			first: caseLabel(PAIR),
		},
		'a cut id with a project suffix → its whole id first': {
			written: `src/d.test.ts::rows > ${cutField('d')} [node]`,
			first: caseLabel(NODE_LONG),
		},
		'a prefix of a name → that whole id first': {
			written: 'src/a.test.ts::adds two',
			first: caseLabel(PLAIN),
		},
		'a typo → the whole id it misspells first': {
			written: 'src/a.test.ts::ads two numbers',
			first: caseLabel(PLAIN),
		},
		'an empty name → unknown, no nearest id': {
			written: 'src/a.test.ts::',
			first: undefined,
		},
	}

	for (const [name, row] of Object.entries(CASES))
		it(name, () => {
			expect(
				firstNearestOf(resolveCaseId({ written: row.written, known: KNOWN, projects: 'exact' })),
			).toBe(row.first)
		})

	it('a suffix no project of the case has → unknown, the same name in the file other projects, in known order', () => {
		expect(
			resolveCaseId({ written: 'src/b.test.ts::shared [worker]', known: KNOWN, projects: 'exact' }),
		).toEqual({
			unknown: { nearest: [caseLabel(SHARED_NODE), caseLabel(SHARED_BROWSER)] },
		})
	})

	it('more than three ids holding the pieces → the first three, in known order', () => {
		expect(nearestCaseIds({ written: 'src/a.test.ts::a', known: KNOWN })).toEqual([
			caseLabel(PLAIN),
			caseLabel(LONG),
			caseLabel(PAIR_DECOY),
		])
	})
})

/** The cut pieces of a name through the module's export: its absence is an assertion failure, not a missing-export error. */
function cutPiecesThroughExport(name: string): unknown {
	const read: unknown = Reflect.get(caseId, 'cutPiecesOf')
	expect(typeof read).toBe('function')
	return typeof read === 'function' ? read({ name }) : undefined
}

/** `holdsInOrder` through the module's export, as `cutPiecesThroughExport` reads `cutPiecesOf`. */
function holdsThroughExport(params: { text: string; pieces: string[] }): unknown {
	const read: unknown = Reflect.get(caseId, 'holdsInOrder')
	expect(typeof read).toBe('function')
	return typeof read === 'function' ? read(params) : undefined
}

describe('cutPiecesOf: the pieces of a cut name, split at each ellipsis and the quote after it (STP-1 R-5)', () => {
	const CASES: Record<string, { name: string; pieces: string[] }> = {
		'a name cut once, its closing quote after the ellipsis → the piece before it': {
			name: "'WS-5 alive, no start recorded -> unco…'",
			pieces: ["'WS-5 alive, no start recorded -> unco"],
		},
		'a name of two cut fields → the pieces around each cut, in order': {
			name: "pair > 'b…' and 'c…'",
			pieces: ["pair > 'b", " and 'c"],
		},
		'a name with no ellipsis → the name whole': {
			name: 'adds two numbers',
			pieces: ['adds two numbers'],
		},
		'an ellipsis alone → no piece': {
			name: "…'",
			pieces: [],
		},
		'a name holding curly quotes → not folded: the pieces keep them': {
			name: '\u{2018}WS-5 unco…\u{2019}',
			pieces: ['\u{2018}WS-5 unco', '\u{2019}'],
		},
	}

	for (const [name, row] of Object.entries(CASES))
		it(name, () => {
			expect(cutPiecesThroughExport(row.name)).toEqual(row.pieces)
		})
})

describe('holdsInOrder: the text holds every piece, each after the one before (STP-1 R-5)', () => {
	const CASES: Record<string, { text: string; pieces: string[]; holds: boolean }> = {
		'the pieces in order → holds': {
			text: "'WS-5 alive, no start recorded -> unconfirmed'",
			pieces: ["'WS-5 alive", ' -> unconf'],
			holds: true,
		},
		'the pieces out of order → does not hold': {
			text: 'abcdef',
			pieces: ['cd', 'ab'],
			holds: false,
		},
		'a piece the text lacks → does not hold': {
			text: 'abcdef',
			pieces: ['ab', 'xy'],
			holds: false,
		},
		'the second piece inside the first one only → does not hold': {
			text: 'abcdef',
			pieces: ['abcd', 'cd'],
			holds: false,
		},
		'no piece → holds': {
			text: 'abcdef',
			pieces: [],
			holds: true,
		},
	}

	for (const [name, row] of Object.entries(CASES))
		it(name, () => {
			expect(holdsThroughExport({ text: row.text, pieces: row.pieces })).toBe(row.holds)
		})
})

/** A name ending in a literal bracketed word: the label of A equals the file and name of B. */
const SUFFIXED_A: TestCaseId = { file: 'f.test.ts', name: 'n', project: 'p' }
const SUFFIXED_B: TestCaseId = { file: 'f.test.ts', name: 'n [p]', project: 'q' }
const SUFFIXED_R: TestCaseId = { file: 'f.test.ts', name: 'n', project: 'r' }
const SUFFIXED: readonly TestCaseId[] = [SUFFIXED_A, SUFFIXED_B, SUFFIXED_R]

describe('resolveCaseId: a name that is another case label', () => {
	it('n in project p, n [p] in project q, n in project r → each case is named by its own label under exact and every, and n is ambiguous between p and r with typable ids', () => {
		function byLabel(projects: CaseIdProjects) {
			return SUFFIXED.map((testCase) =>
				resolveCaseId({ written: caseLabel(testCase), known: SUFFIXED, projects }),
			)
		}
		const ambiguous = resolveCaseId({ written: 'f.test.ts::n', known: SUFFIXED, projects: 'exact' })
		const ambiguousLine =
			'ambiguous' in ambiguous
				? caseIdRefusalOf({ written: 'f.test.ts::n', resolution: ambiguous, known: SUFFIXED })
				: ''
		const ids = [caseLabel(SUFFIXED_A), caseLabel(SUFFIXED_R)]

		expect({
			exact: byLabel('exact'),
			every: byLabel('every'),
			ambiguous,
			ambiguousLine,
		}).toEqual({
			exact: SUFFIXED.map((testCase) => ({ cases: [testCase] })),
			every: SUFFIXED.map((testCase) => ({ cases: [testCase] })),
			ambiguous: { ambiguous: ids },
			ambiguousLine: fillMessage({
				template: CASE_ID_AMBIGUOUS,
				values: {
					written: shellWord('f.test.ts::n'),
					count: String(ids.length),
					ids: ids.map(shellWord).join(', '),
				},
			}),
		})
	})
})

const NOW = new Date('2026-12-21T12:00:00.000Z')
const LONG_NAME = 'q'.repeat(60)
const ADD_STUB =
	"export function add(left: number, right: number): number {\n\tthrow new Error('not implemented: add')\n}\n"
const ADD_IMPLEMENTED =
	'export function add(left: number, right: number): number {\n\treturn left + right\n}\n'
const LONG_ROWS_TEXT = [
	"import { expect, it } from 'vitest'",
	"import { add } from './add.ts'",
	`it.each([{ name: '${LONG_NAME}' }])('$name', () => { expect(add(1, 2)).toBe(3) })`,
	'',
].join('\n')

describe('an unused lot file entry under a cut id', { timeout: HELPER_SCENARIO_TIMEOUT }, () => {
	it('an accept entry under the cut id of a sixty-character row → the gate line names its whole id as the closest', async () => {
		const root = createVitestPackage({
			dialecte: { gate: { fast: [{ name: 'check', run: 'true' }] } },
		})
		writeFiles({ root, files: { 'src/add.ts': ADD_STUB, 'src/long.test.ts': LONG_ROWS_TEXT } })
		const red = await runTdd({ cwd: root, argv: ['red'], now: () => NOW })
		writeFiles({ root, files: { 'src/add.ts': ADD_IMPLEMENTED } })
		const green = await runTdd({ cwd: root, argv: ['green'], now: () => NOW })
		writeFiles({
			root,
			files: {
				'.dialecte/lot.json': JSON.stringify({
					accept: [{ case: `src/long.test.ts::${cutField('q')}`, reason: 'a cut id' }],
				}),
			},
		})

		const gate = await runGate({ cwd: root, argv: ['--declare', 'src/'] })

		const closest = gate.output
			.split('\n')
			.filter((line) => line.trim().startsWith('unused '))
			.map((line) => /; the closest: (.*) \(a cut id\)/.exec(line)?.[1])
		expect({ red: red.exitCode, green: green.exitCode, closest }).toEqual({
			red: 0,
			green: 0,
			closest: [`src/long.test.ts::'${LONG_NAME}'`],
		})
	})
})
