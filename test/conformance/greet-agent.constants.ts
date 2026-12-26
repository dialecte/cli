/** The files the agent of the conformance walk writes, whole, for the one step of the world's lot. */

/** The test writer's: the test of the step's behaviour. */
export const GREET_TEST_TEXT = `import assert from 'node:assert/strict'
import { test } from 'node:test'

import { greet } from './greet.ts'

test('a name -> its greeting', () => {
	assert.equal(greet('Ada'), 'Hello, Ada')
})
`

/** The test writer's: the declaration the test is red on. */
export const GREET_STUB_TEXT = `export function greet(name) {
	throw new Error('not implemented')
}
`

/** The implementer's. */
export const GREET_TEXT = `export function greet(name) {
	return \`Hello, \${name}\`
}
`

export const GREET_PERSON = 'tester'
export const GREET_VERDICT = 'approve'
export const GREET_COMMIT_MESSAGE = 'feat: greet a name'
