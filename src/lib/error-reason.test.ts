/** An error is told by its kind and place, never by the text the parser read. */
import { errorReasonOf, errorTextOf, firstLineOf } from './error-reason.ts'

import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

/** A group left open, held in a value: the linter refuses it written in the call. */
const OPEN_GROUP = '(FAKE'

/** What `run` throws. */
function thrownBy(run: () => unknown): unknown {
	try {
		run()
	} catch (error) {
		return error
	}
	return undefined
}

describe('errorTextOf, firstLineOf and errorReasonOf', () => {
	it.each([
		{
			name: 'E1: a bare word as a JSON value → JSON syntax error',
			run: () => JSON.parse('{ "a": FAKE }'),
			text: 'JSON syntax error',
			reason: 'JSON syntax error',
		},
		{
			name: 'E2: a bare word as the whole JSON → JSON syntax error',
			run: () => JSON.parse('FAKE'),
			text: 'JSON syntax error',
			reason: 'JSON syntax error',
		},
		{
			name: 'E3: a missing comma in JSON → the kind and the place',
			run: () => JSON.parse('{ "a": "FAKE" "b": 1 }'),
			text: 'JSON syntax error at position 14 (line 1 column 15)',
			reason: 'JSON syntax error at position 14 (line 1 column 15)',
		},
		{
			name: 'E4: a JSON cut short → JSON syntax error',
			run: () => JSON.parse('{ "a":'),
			text: 'JSON syntax error',
			reason: 'JSON syntax error',
		},
		{
			name: 'E5: a regular expression with an open group → not a valid regular expression',
			run: () => new RegExp(OPEN_GROUP),
			text: 'not a valid regular expression',
			reason: 'not a valid regular expression',
		},
		{
			name: 'E6: a YAML plain value on a reserved character → the kind and the place, the reason its code',
			run: () => parse('a: @FAKE\n'),
			text: 'YAML syntax error at line 1, column 4',
			reason: 'BAD_SCALAR_START',
		},
		{
			name: 'E7: a YAML alias with no anchor → YAML alias not set',
			run: () => parse('a: *FAKE\n'),
			text: 'YAML alias not set',
			reason: 'YAML alias not set',
		},
		{
			name: "E8: the cli's own refusal → its message",
			run: () => {
				throw new Error('gate: no base')
			},
			text: 'gate: no base',
			reason: 'gate: no base',
		},
		{
			name: "E9: a script's own syntax error → its message",
			run: () => {
				throw new SyntaxError("Unexpected token '}'")
			},
			text: "Unexpected token '}'",
			reason: "Unexpected token '}'",
		},
	])('$name', ({ run, text, reason }) => {
		const error = thrownBy(run)

		expect({
			errorText: errorTextOf(error),
			firstLine: firstLineOf(error),
			reason: errorReasonOf(error),
		}).toEqual({ errorText: text, firstLine: text, reason })
	})
})
