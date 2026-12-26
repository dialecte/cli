/**
 * The retirements of a lot, read and appended in the lot store's `retirements.jsonl`: only the lines of the asked
 * package and kind, a torn line skipped, oldest first; the cut of a case is the latest `through` of its retirements,
 * the label compared with its project suffix; an appended line reads back whole.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { RETIRE_REASON } from '../../../test/retire-lot.constants.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { RETIREMENTS_FILE } from '../store/retirements.constants.ts'
import { RETIRED_STORE_KIND } from './retired-reds.constants.ts'
import { appendRetiredLine, readRetiredReds, retiredCutOf } from './retired-reds.ts'

import { describe, expect, it } from 'vitest'

import type { RetiredRed, RetiredRedLine } from './retired-reds.types.ts'

const FILE = 'src/a.test.ts'

/** A retired line of `case` at the times; `by` and `reason` are fixed. */
function lineOf(params: {
	case: string
	package?: string
	through: string
	kind?: string
}): Record<string, unknown> {
	return {
		kind: params.kind ?? RETIRED_STORE_KIND,
		package: params.package ?? '',
		case: params.case,
		redAt: '2026-11-24T09:00:00.000Z',
		through: params.through,
		reason: RETIRE_REASON,
		by: 'a-person',
		at: '2026-11-24T11:00:00.000Z',
	}
}

/** The line as a reader returns it: without its kind and package. */
function retiredOf(line: Record<string, unknown>): RetiredRed {
	const { kind, package: owner, ...rest } = line
	void kind
	void owner
	return rest as RetiredRed
}

/** A lot folder holding `retirements.jsonl` with `text`. */
function lotFolderWith(text: string): string {
	const lotFolder = temporaryFolder('dialecte-retired-')
	writeFileSync(join(lotFolder, RETIREMENTS_FILE), text)
	return lotFolder
}

const ONE = `${FILE}::a > one`
const TWO = `${FILE}::a > two`
const FIRST = '2026-11-24T09:30:00.000Z'
const SECOND = '2026-11-24T09:50:00.000Z'

/** Each line of a store file, parsed; the empty one after its last newline kept. */
function parsedLines(text: string): unknown[] {
	return text.split('\n').map(function parsed(line) {
		return line === '' ? '' : (JSON.parse(line) as unknown)
	})
}

describe('retired reds of a lot', () => {
	it.each([
		{
			row: 'P1: lines of two packages, a torn line and a line of another kind → only the retired lines of this package, oldest first',
			observed: () => {
				const lines = [
					lineOf({ case: ONE, through: FIRST }),
					lineOf({ case: ONE, package: 'other', through: SECOND }),
					lineOf({ case: ONE, kind: 'other', through: SECOND }),
					lineOf({ case: TWO, through: SECOND }),
				]
				const text = [lines[0], lines[1], '{"kind":"retired","pack', lines[2], lines[3]]
					.map((line) => (typeof line === 'string' ? line : JSON.stringify(line)))
					.join('\n')
				return readRetiredReds({ lotFolder: lotFolderWith(`${text}\n`), package: '' })
			},
			expected: () => [
				retiredOf(lineOf({ case: ONE, through: FIRST })),
				retiredOf(lineOf({ case: TWO, through: SECOND })),
			],
		},
		{
			row: 'P2: two lines of one case, through T1 < T2 → the cut is T2; another case has none',
			observed: () => {
				const retired = [
					retiredOf(lineOf({ case: ONE, through: FIRST })),
					retiredOf(lineOf({ case: ONE, through: SECOND })),
				]
				return [
					retiredCutOf({ retired, testCase: { file: FILE, name: 'a > one', project: '' } }),
					retiredCutOf({ retired, testCase: { file: FILE, name: 'a > two', project: '' } }),
				]
			},
			expected: () => [SECOND, undefined],
		},
		{
			row: 'P2: a retired label with a project suffix → the cut of that project only',
			observed: () => {
				const retired = [retiredOf(lineOf({ case: `${ONE} [p1]`, through: SECOND }))]
				return [
					retiredCutOf({ retired, testCase: { file: FILE, name: 'a > one', project: 'p1' } }),
					retiredCutOf({ retired, testCase: { file: FILE, name: 'a > one', project: 'p2' } }),
					retiredCutOf({ retired, testCase: { file: FILE, name: 'a > one', project: '' } }),
				]
			},
			expected: () => [SECOND, undefined, undefined],
		},
		{
			row: 'P3: a line appended to a lot folder with no file → the file holds it whole and the reader returns it',
			observed: () => {
				const lotFolder = temporaryFolder('dialecte-retired-')
				const line = lineOf({ case: ONE, through: FIRST }) as RetiredRedLine
				appendRetiredLine({ lotFolder, line })
				return {
					file: existsSync(join(lotFolder, RETIREMENTS_FILE))
						? parsedLines(readFileSync(join(lotFolder, RETIREMENTS_FILE), 'utf8'))
						: undefined,
					read: readRetiredReds({ lotFolder, package: '' }),
				}
			},
			expected: () => {
				const line = lineOf({ case: ONE, through: FIRST })
				return { file: [{ ...line, judge: expect.any(Object) }, ''], read: [retiredOf(line)] }
			},
		},
	])('$row', ({ observed, expected }) => {
		expect(observed()).toEqual(expected())
	})
})
