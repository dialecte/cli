/**
 * Config layers (design SO4-A section 5, cases A-3 and A-4): a base and packs fold in order, add or tighten only;
 * `deny` is a union and wins over `allow`; a pack that widens roots, sandbox, access or mode is refused.
 */
import { assembleSessionConfig } from './config-layers.ts'

import { describe, expect, it } from 'vitest'

import type { BaseLayer, PackLayer } from './config-layers.types.ts'
import type { McpServerSpec } from './session-options.types.ts'

const SERVER_A: McpServerSpec = {
	name: 'server-a',
	command: 'server-a-bin',
	args: ['--x'],
	env: {},
}
const SERVER_B: McpServerSpec = {
	name: 'server-b',
	command: 'server-b-bin',
	args: [],
	env: { K: 'v' },
}
const SERVER_C: McpServerSpec = { name: 'server-c', command: 'server-c-bin', args: [], env: {} }

const BASE: BaseLayer = {
	access: 'edit',
	writeRoots: ['/work/tree'],
	sandbox: 'required',
	mcpServers: [SERVER_A],
	allow: ['WebFetch', 'Read'],
	deny: ['Bash(curl:*)'],
}

const PACK_ONE: PackLayer = {
	name: 'pack-one',
	version: '1.0.0',
	mcpServers: [SERVER_B],
	allow: ['Grep'],
	deny: ['WebFetch', 'Bash(curl:*)'],
}

const PACK_TWO: PackLayer = {
	name: 'pack-two',
	version: '2.1.0',
	mcpServers: [SERVER_C],
	allow: ['WebFetch'],
	deny: ['Task'],
}

/** A pack as a file could hold it: any key. The folding reader must refuse what a pack may not carry. */
function looseLayer(value: Record<string, unknown>): PackLayer {
	return value as unknown as PackLayer
}

/** The request of a base and both packs. */
function foldRequest() {
	return { base: BASE, packs: [PACK_ONE, PACK_TWO] }
}

describe('assembleSessionConfig', () => {
	it('base + two packs -> servers in fold order', () => {
		expect(assembleSessionConfig(foldRequest())).toMatchObject({
			config: { mcpServers: [SERVER_A, SERVER_B, SERVER_C] },
		})
	})

	it('base + two packs -> deny is the union, no repeat', () => {
		expect(assembleSessionConfig(foldRequest())).toMatchObject({
			config: { deny: ['Bash(curl:*)', 'WebFetch', 'Task'] },
		})
	})

	it('a tool denied by one pack and allowed by a later one -> denied, absent from allow', () => {
		expect(assembleSessionConfig(foldRequest())).toMatchObject({
			config: { allow: ['Read', 'Grep'] },
		})
	})

	it('base + two packs -> the base roots, sandbox and access are kept', () => {
		expect(assembleSessionConfig(foldRequest())).toMatchObject({
			config: { access: 'edit', writeRoots: ['/work/tree'], sandbox: 'required' },
		})
	})

	it('base + two packs -> the pack set as name@version, in order', () => {
		expect(assembleSessionConfig(foldRequest())).toMatchObject({
			packSet: ['pack-one@1.0.0', 'pack-two@2.1.0'],
		})
	})

	it('a base alone with no optional list -> empty servers, allow and deny', () => {
		expect(
			assembleSessionConfig({
				base: { access: 'read', writeRoots: [], sandbox: 'none' },
				packs: [],
			}),
		).toEqual({
			config: {
				access: 'read',
				writeRoots: [],
				sandbox: 'none',
				mcpServers: [],
				allow: [],
				deny: [],
			},
			packSet: [],
		})
	})
})

const WIDENING = [
	{ key: 'writeRoots', value: ['/elsewhere'] },
	{ key: 'sandbox', value: 'none' },
	{ key: 'access', value: 'edit' },
	{ key: 'mode', value: 'auto' },
	{ key: 'model', value: 'model-a' },
	{ key: 'effort', value: 'high' },
]

describe('assembleSessionConfig refusals', () => {
	it.each(WIDENING)('a pack carrying $key -> unknown-key naming it', ({ key, value }) => {
		const pack = looseLayer({ name: 'pack-one', version: '1.0.0', [key]: value })
		expect(assembleSessionConfig({ base: BASE, packs: [pack] })).toMatchObject({
			refusal: 'unknown-key',
			line: expect.stringContaining(key),
		})
	})

	it('a base carrying a mode -> unknown-key naming mode', () => {
		const base = { ...BASE, mode: 'auto' } as unknown as BaseLayer
		expect(assembleSessionConfig({ base, packs: [] })).toMatchObject({
			refusal: 'unknown-key',
			line: expect.stringContaining('mode'),
		})
	})

	it('a pack naming an MCP server the base already holds -> layer-conflict naming it', () => {
		const pack: PackLayer = { name: 'pack-one', version: '1.0.0', mcpServers: [SERVER_A] }
		expect(assembleSessionConfig({ base: BASE, packs: [pack] })).toMatchObject({
			refusal: 'layer-conflict',
			line: expect.stringContaining('server-a'),
		})
	})

	it('two packs naming the same MCP server -> layer-conflict', () => {
		const first: PackLayer = { name: 'pack-one', version: '1.0.0', mcpServers: [SERVER_B] }
		const second: PackLayer = { name: 'pack-two', version: '1.0.0', mcpServers: [SERVER_B] }
		expect(assembleSessionConfig({ base: BASE, packs: [first, second] })).toMatchObject({
			refusal: 'layer-conflict',
		})
	})
})
