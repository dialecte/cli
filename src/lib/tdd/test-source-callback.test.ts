/**
 * The body of a suite whose title is itself a function (vitest takes `name: string | Function`): the callback read is
 * the suite's, never the title's.
 */
import { parseTestSource, scriptKindOf, suiteBodyOf } from './test-source.ts'

import { describe, expect, it } from 'vitest'

const TEXT = [
	'describe(function add() {}, () => {',
	"\tit('one', () => {",
	'\t\texpect(1).toBe(1)',
	'\t})',
	'})',
	'',
].join('\n')

describe('suiteBodyOf: a suite titled by a function', () => {
	it('a function as title, then the callback → the statements of the callback', () => {
		const source = parseTestSource({ text: TEXT, kind: scriptKindOf('src/add.test.ts') })

		const body = suiteBodyOf(source.statements[0])

		expect(body?.statements.map((statement) => statement.getText(source))).toEqual([
			"it('one', () => {\n\t\texpect(1).toBe(1)\n\t})",
		])
	})
})
