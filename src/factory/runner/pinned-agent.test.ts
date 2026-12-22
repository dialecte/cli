/**
 * Pinned-agent rows (design SO4-A section 5, cases A-1 and A-2): a row is data, read by one pure reader against
 * `pinned-agent.schema.json`; an unknown key, a `mode` key, another schema version or an unknown profile is refused
 * with its id.
 */
import { readFileSync } from 'node:fs'

import { faultLinesOf, schemaFaultsOf } from '../json-schema/schema-faults.ts'
import { parsePinnedAgent } from './parse-pinned-agent.ts'
import { PINNED_AGENTS } from './pinned-agents.constants.ts'

import { describe, expect, it } from 'vitest'

import type { JsonSchema } from '../json-schema/json-schema.types.ts'

const ROW_SCHEMA = JSON.parse(
	readFileSync(new URL('./pinned-agent.schema.json', import.meta.url), 'utf8'),
) as JsonSchema

/** A whole row of another agent, the shape the shipped row has. */
const ROW = {
	schema: 1,
	id: 'agent-a',
	command: 'agent-a-acp',
	args: ['--stdio'],
	env: { AGENT_A_WIRE: 'v1' },
	adapterVersion: '1.2.3',
	protocolVersion: 1,
	profile: 'acp-generic',
	expects: ['load', 'close'],
}

/** The faults of a value against the row schema. */
function rowFaultsOf(value: unknown): string[] {
	return faultLinesOf({
		faults: schemaFaultsOf({
			value,
			schema: ROW_SCHEMA,
			schemas: { 'pinned-agent.schema.json': ROW_SCHEMA },
		}),
	})
}

const { command: _command, ...ROW_WITHOUT_COMMAND } = ROW

const REFUSED = [
	{
		description: 'a row with an unknown key -> unknown-key naming it',
		value: { ...ROW, colour: 'red' },
		refusal: 'unknown-key',
		names: 'colour',
	},
	{
		description: 'a row with a mode key -> unknown-key naming it',
		value: { ...ROW, mode: 'auto' },
		refusal: 'unknown-key',
		names: 'mode',
	},
	{
		description: 'a row of schema 2 -> schema-unknown naming the version',
		value: { ...ROW, schema: 2 },
		refusal: 'schema-unknown',
		names: '2',
	},
	{
		description: 'a row naming an unknown profile -> unknown-profile naming it',
		value: { ...ROW, profile: 'profile-z' },
		refusal: 'unknown-profile',
		names: 'profile-z',
	},
	{
		description: 'a row without its command -> row-invalid naming command',
		value: ROW_WITHOUT_COMMAND,
		refusal: 'row-invalid',
		names: 'command',
	},
	{
		description: 'a row expecting a capability that does not exist -> row-invalid naming it',
		value: { ...ROW, expects: ['teleport'] },
		refusal: 'row-invalid',
		names: 'teleport',
	},
]

describe('parsePinnedAgent', () => {
	it('the shipped Claude row -> read back as the same row', () => {
		expect(parsePinnedAgent({ value: PINNED_AGENTS[0] })).toEqual(PINNED_AGENTS[0])
	})

	it('a whole row of the generic profile -> read back as the same row', () => {
		expect(parsePinnedAgent({ value: ROW })).toEqual(ROW)
	})

	it.each(REFUSED)('$description (id)', ({ value, refusal }) => {
		expect(parsePinnedAgent({ value })).toMatchObject({ refusal })
	})

	it.each(REFUSED)('$description (line)', ({ value, names }) => {
		expect(parsePinnedAgent({ value })).toMatchObject({ line: expect.stringContaining(names) })
	})
})

describe('parsePinnedAgent: a profile of the wrong type', () => {
	it('a row whose profile is a number -> row-invalid naming profile', () => {
		expect(parsePinnedAgent({ value: { ...ROW, profile: 5 } })).toMatchObject({
			refusal: 'row-invalid',
			line: expect.stringContaining('profile'),
		})
	})
})

describe('pinned-agent.schema.json', () => {
	it('schema agreement: both whole rows validate, and an unknown key, a mode key, schema 2, a missing command and an unknown expectation do not', () => {
		expect({
			shipped: rowFaultsOf(PINNED_AGENTS[0]),
			generic: rowFaultsOf(ROW),
			unknownKey: rowFaultsOf({ ...ROW, colour: 'red' }).length > 0,
			modeKey: rowFaultsOf({ ...ROW, mode: 'auto' }).length > 0,
			schemaTwo: rowFaultsOf({ ...ROW, schema: 2 }).length > 0,
			noCommand: rowFaultsOf(ROW_WITHOUT_COMMAND).length > 0,
			teleport: rowFaultsOf({ ...ROW, expects: ['teleport'] }).length > 0,
		}).toEqual({
			shipped: [],
			generic: [],
			unknownKey: true,
			modeKey: true,
			schemaTwo: true,
			noCommand: true,
			teleport: true,
		})
	})
})
