/**
 * R21 (SGN-1 step 5): the scope step of the `gate --hook` help, and of the generated `doc/commands/gate.md`, names the
 * add as an ask to the orchestrator, run from the main checkout, never a `--by lot-session` self-add.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { GATE_DEFINITION } from './definitions/gate.constants.ts'

import { describe, expect, it } from 'vitest'

/** Where the scope step's words start and end in the `--hook` clause. */
const SCOPE_STEP_START = 'the scope step comes first'
const SCOPE_STEP_END = 'then the design step'

const ASKED_FOR = ['--by <who>', 'orchestrator', 'main checkout']

function definitionText(): string {
	return JSON.stringify(GATE_DEFINITION)
}

function documentationText(): string {
	return readFileSync(join(import.meta.dirname, '../../../doc/commands/gate.md'), 'utf8')
}

/** The scope step's words, the lines of a wrapped page joined. */
function scopeStepOf(text: string): string {
	const joined = text.replace(/\s+/g, ' ')
	const start = joined.indexOf(SCOPE_STEP_START)
	return joined.slice(start, joined.indexOf(SCOPE_STEP_END, start))
}

const ROWS: { title: string; textOf: () => string }[] = [
	{ title: 'the gate definition', textOf: definitionText },
	{ title: 'doc/commands/gate.md', textOf: documentationText },
]

describe('gate --hook help - the scope step', () => {
	it.each(ROWS)('$title asks the orchestrator, from the main checkout', ({ textOf }) => {
		const text = textOf()

		const step = scopeStepOf(text)

		expect({
			named: ASKED_FOR.filter((words) => step.includes(words)),
			selfAdd: step.includes('--by lot-session'),
		}).toEqual({ named: ASKED_FOR, selfAdd: false })
	})
})
