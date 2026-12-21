import type { ScanSample } from './crossing-scan.types.ts'

/** The `vi` calls whose first argument is a module specifier. */
export const VI_MODULE_CALLS: readonly string[] = [
	'mock',
	'doMock',
	'unmock',
	'doUnmock',
	'importActual',
	'importMock',
]

/** Where the sample texts pretend to live: a file of the factory, two folders deep. */
export const SAMPLE_FILE = 'src/factory/runner/sample.ts'

/** One sample per import channel, read by the same extraction as the tree: a blind channel shows as a miss. */
export const SCAN_SAMPLES: readonly ScanSample[] = [
	{
		channel: 'static import',
		text: "import { x } from '../../lib/static.ts'",
		expected: { kind: 'crossing', target: 'src/lib/static.ts' },
	},
	{
		channel: 'dynamic import',
		text: "export const m = await import('../../lib/dynamic.ts')",
		expected: { kind: 'crossing', target: 'src/lib/dynamic.ts' },
	},
	{
		channel: 'type query',
		text: "export type T = import('../../lib/type-query.ts').T",
		expected: { kind: 'crossing', target: 'src/lib/type-query.ts' },
	},
	{
		channel: 'require',
		text: "export const r = require('../../lib/required.js')",
		expected: { kind: 'crossing', target: 'src/lib/required.js' },
	},
	{
		channel: 'triple-slash path',
		text: '/// <reference path="../../lib/referenced.d.ts" />',
		expected: { kind: 'crossing', target: 'src/lib/referenced.d.ts' },
	},
	{
		channel: 'triple-slash types, declared',
		text: '/// <reference types="node" />',
		expected: { kind: 'allowed' },
	},
	{
		channel: 'triple-slash types, undeclared',
		text: '/// <reference types="not-declared" />',
		expected: { kind: 'crossing', target: 'not-declared' },
	},
	{
		channel: 'declare module in a module',
		text: "export {}\ndeclare module '../../lib/ambient-in-module.ts' {}",
		expected: { kind: 'crossing', target: 'src/lib/ambient-in-module.ts' },
	},
	{
		channel: 'declare module in a script',
		text: "declare module '../../lib/ambient-in-script.ts' {}",
		expected: { kind: 'crossing', target: 'src/lib/ambient-in-script.ts' },
	},
	{
		channel: 'vi.mock',
		text: "vi.mock('../../lib/mocked.ts')",
		expected: { kind: 'crossing', target: 'src/lib/mocked.ts' },
	},
	{
		channel: 'vi.doUnmock',
		text: "vi.doUnmock('../../lib/unmocked.ts')",
		expected: { kind: 'crossing', target: 'src/lib/unmocked.ts' },
	},
	{
		channel: 'own name',
		text: "import { x } from '@dialecte/cli/lookups'",
		expected: { kind: 'crossing', target: '@dialecte/cli/lookups' },
	},
	{
		channel: 'undeclared bare alias',
		text: "import { x } from '@alias/thing'",
		expected: { kind: 'crossing', target: '@alias/thing' },
	},
	{
		channel: 'percent escape in a relative path',
		text: "import { x } from '../../factory/%2e%2e/lib/x.ts'",
		expected: { kind: 'crossing', target: '../../factory/%2e%2e/lib/x.ts' },
	},
	{
		channel: 'backslash in a relative path',
		text: "import { x } from '..\\\\..\\\\lib\\\\x.ts'",
		expected: { kind: 'crossing', target: '..\\..\\lib\\x.ts' },
	},
	{
		channel: 'query mark in a relative path',
		text: "import { x } from '../../factory/..?x/lib/x.ts'",
		expected: { kind: 'crossing', target: '../../factory/..?x/lib/x.ts' },
	},
	{
		channel: 'tab in a relative path',
		text: "import { x } from './\\t../lib/x.ts'",
		expected: { kind: 'crossing', target: './\t../lib/x.ts' },
	},
	{
		channel: 'non-ASCII character in a relative path',
		text: "import { x } from '../../factory/\\u2024\\u2024/lib/x.ts'",
		expected: { kind: 'crossing', target: '../../factory/\u2024\u2024/lib/x.ts' },
	},
	{
		channel: 'scheme in any case',
		text: "import { x } from 'FILE:/abs/lib/x.ts'",
		expected: { kind: 'crossing', target: 'FILE:/abs/lib/x.ts' },
	},
	{
		channel: 'absolute path',
		text: "import { x } from '/abs/lib/x.ts'",
		expected: { kind: 'crossing', target: '/abs/lib/x.ts' },
	},
	{
		channel: 'hash alias',
		text: "import { x } from '#internal/x'",
		expected: { kind: 'crossing', target: '#internal/x' },
	},
	{
		channel: 'node builtin',
		text: "import { readFileSync } from 'node:fs'",
		expected: { kind: 'allowed' },
	},
	{
		channel: 'declared package',
		text: "import { parse } from 'yaml'",
		expected: { kind: 'allowed' },
	},
	{
		channel: 'factory re-entry',
		text: "import { x } from '../../factory/runner/other.ts'",
		expected: { kind: 'internal' },
	},
]
