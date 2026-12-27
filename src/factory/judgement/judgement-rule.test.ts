/**
 * A judgement's permission rule: it never holds a request for a person. A read or search inside the repository is
 * allowed, every command and change is rejected, and a refused read or search is counted, as is a refused request that
 * states no kind.
 */
import { join } from 'node:path'

import { judgedFoldersOf, lookOf, ruledOf } from './__tests__/judgement-kit.ts'

import { describe, expect, it } from 'vitest'

type Folders = ReturnType<typeof judgedFoldersOf>
type RawCase = { name: string; rawInput: (folders: Folders) => unknown }

describe('judgementRuleOf: a look naming no path, nothing in it leading outside -> allowed', () => {
	it.each<RawCase>([
		{ name: 'a pattern alone', rawInput: () => ({ pattern: 'transcriptOf' }) },
		{ name: 'a relative folder', rawInput: () => ({ pattern: 'a', path: 'src' }) },
		{
			name: 'an absolute folder inside',
			rawInput: ({ repository }) => ({ pattern: 'a', path: join(repository, 'src') }),
		},
		{ name: 'the repository itself', rawInput: ({ repository }) => ({ path: repository }) },
	])('$name', ({ rawInput }) => {
		const folders = judgedFoldersOf()
		const input = rawInput(folders)
		const requests = ['read', 'search'].map((kind) => lookOf({ kind, rawInput: input }))

		expect(ruledOf({ repository: folders.repository, requests })).toEqual({
			decisions: ['allow', 'allow'],
			refused: 0,
		})
	})
})

const OUTSIDE_RAW_INPUTS: readonly RawCase[] = [
	{
		name: 'an absolute path outside',
		rawInput: ({ elsewhere }) => ({ pattern: 'a', path: elsewhere }),
	},
	{
		name: 'a folder beside it whose name starts with its name',
		rawInput: ({ repository }) => ({ pattern: 'a', path: `${repository}-other` }),
	},
	{
		name: 'an absolute path through a link that leads outside',
		rawInput: ({ repository }) => ({ path: join(repository, 'link', 'secret.txt') }),
	},
	{ name: 'a .. step first', rawInput: () => ({ pattern: 'a', path: '../elsewhere' }) },
	{ name: 'a .. step further in', rawInput: () => ({ pattern: 'src/../../*' }) },
	{ name: 'a leading ~', rawInput: () => ({ pattern: 'a', path: '~/notes' }) },
	{
		name: 'a text in a list that leads outside',
		rawInput: ({ elsewhere }) => ({ paths: ['src', elsewhere] }),
	},
	{
		name: 'a pattern that is an absolute path outside',
		rawInput: ({ elsewhere }) => ({ pattern: join(elsewhere, '*') }),
	},
	{ name: 'a folder that is .. alone', rawInput: () => ({ pattern: 'a', path: '..' }) },
	{ name: 'a folder that is ~ alone', rawInput: () => ({ pattern: 'a', path: '~' }) },
	{
		name: 'a text one level down that leads outside',
		rawInput: ({ elsewhere }) => ({ options: { path: elsewhere } }),
	},
	{ name: 'an absolute path among braces', rawInput: () => ({ pattern: '{a,/etc}' }) },
	{ name: 'a file address', rawInput: () => ({ path: 'file:///etc' }) },
	{
		name: 'a relative path through a link that leads outside',
		rawInput: () => ({ path: 'link/secret.txt' }),
	},
	{
		name: 'a relative pattern through a link that leads outside',
		rawInput: () => ({ pattern: 'link/**' }),
	},
]

describe('judgementRuleOf: a look naming no path that may lead outside -> refused and counted', () => {
	it.each<RawCase>([
		...OUTSIDE_RAW_INPUTS,
		{ name: 'no raw input', rawInput: () => undefined },
		{ name: 'a raw input that is null', rawInput: () => null },
	])('$name', ({ rawInput }) => {
		const folders = judgedFoldersOf()
		const input = rawInput(folders)
		const requests = ['read', 'search'].map((kind) => lookOf({ kind, rawInput: input }))

		expect(ruledOf({ repository: folders.repository, requests })).toEqual({
			decisions: ['reject', 'reject'],
			refused: 2,
		})
	})
})

describe('judgementRuleOf: a look naming the repository, its raw input leading outside -> refused and counted', () => {
	it.each<RawCase>(OUTSIDE_RAW_INPUTS)('$name', ({ rawInput }) => {
		const folders = judgedFoldersOf()
		const input = rawInput(folders)
		const locations = [folders.repository]
		const requests = ['read', 'search'].map((kind) => lookOf({ kind, rawInput: input, locations }))

		expect(ruledOf({ repository: folders.repository, requests })).toEqual({
			decisions: ['reject', 'reject'],
			refused: 2,
		})
	})
})

describe('judgementRuleOf: a raw input holding a command -> refused whatever kind it states', () => {
	it.each<{ name: string; kind: string; rawInput: unknown; refused: number }>([
		{ name: 'a read naming no path', kind: 'read', rawInput: { command: 'touch x' }, refused: 1 },
		{
			name: 'a search naming no path',
			kind: 'search',
			rawInput: { command: 'touch x' },
			refused: 1,
		},
		{
			name: 'a command a station may run',
			kind: 'execute',
			rawInput: { command: 'git status' },
			refused: 0,
		},
		{
			name: 'a command on no list',
			kind: 'execute',
			rawInput: { command: 'touch x' },
			refused: 0,
		},
		{ name: 'a thought holding one', kind: 'think', rawInput: { command: 'touch x' }, refused: 0 },
		{
			name: 'a read holding one a level down',
			kind: 'read',
			rawInput: { options: { command: 'touch x' } },
			refused: 1,
		},
	])('$name', ({ kind, rawInput, refused }) => {
		const { repository } = judgedFoldersOf()
		const request = lookOf({ kind, rawInput })

		expect(ruledOf({ repository, requests: [request] })).toEqual({
			decisions: ['reject'],
			refused,
		})
	})

	it.each<{ name: string; kind: string; named: string }>([
		{ name: 'a read naming a path inside', kind: 'read', named: 'src/ended.ts' },
		{ name: 'a search naming a path inside', kind: 'search', named: 'src' },
	])('$name', ({ kind, named }) => {
		const { repository } = judgedFoldersOf()
		const locations = [join(repository, named)]
		const request = lookOf({ kind, rawInput: { command: 'touch x' }, locations })

		expect(ruledOf({ repository, requests: [request] })).toEqual({
			decisions: ['reject'],
			refused: 1,
		})
	})
})

describe('judgementRuleOf: a look whose command is a list of words -> refused and counted', () => {
	it.each(['read', 'search'])('a %s', (kind) => {
		const { repository } = judgedFoldersOf()
		const request = lookOf({ kind, rawInput: { command: ['touch', 'x'] } })

		expect(ruledOf({ repository, requests: [request] })).toEqual({
			decisions: ['reject'],
			refused: 1,
		})
	})
})

describe("judgementRuleOf: a named path -> as the station's rule, what it would hold refused", () => {
	it.each<{ name: string; path: (folders: Folders) => string; decision: string; refused: number }>([
		{
			name: 'a file inside',
			path: ({ repository }) => join(repository, 'src', 'ended.ts'),
			decision: 'allow',
			refused: 0,
		},
		{
			name: 'a file outside',
			path: ({ elsewhere }) => join(elsewhere, 'secret.txt'),
			decision: 'reject',
			refused: 1,
		},
		{
			name: 'a link inside leading outside',
			path: ({ repository }) => join(repository, 'link', 'secret.txt'),
			decision: 'reject',
			refused: 1,
		},
	])('$name', ({ path, decision, refused }) => {
		const folders = judgedFoldersOf()
		const named = path(folders)
		const requests = ['read', 'search'].map((kind) =>
			lookOf({ kind, rawInput: { file_path: named }, locations: [named] }),
		)

		expect(ruledOf({ repository: folders.repository, requests })).toEqual({
			decisions: [decision, decision],
			refused: refused * 2,
		})
	})
})

describe('judgementRuleOf: a look naming a location inside, its raw input leading outside -> refused and counted', () => {
	it.each<{
		name: string
		kind: string
		named: string
		rawInput: (folders: Folders) => unknown
	}>([
		{
			name: 'a search with a pattern climbing outside',
			kind: 'search',
			named: '.',
			rawInput: ({ repository }) => ({ path: repository, pattern: '../../**' }),
		},
		{
			name: 'a search with an absolute pattern outside',
			kind: 'search',
			named: '.',
			rawInput: ({ repository }) => ({ path: repository, pattern: '/etc/*' }),
		},
		{
			name: 'a read with a raw input naming a file outside',
			kind: 'read',
			named: 'package.json',
			rawInput: () => ({ file_path: '/etc/passwd' }),
		},
	])('$name', ({ kind, named, rawInput }) => {
		const folders = judgedFoldersOf()
		const locations = [join(folders.repository, named)]
		const request = lookOf({ kind, rawInput: rawInput(folders), locations })

		expect(ruledOf({ repository: folders.repository, requests: [request] })).toEqual({
			decisions: ['reject'],
			refused: 1,
		})
	})
})

describe('judgementRuleOf: any other request -> never held, and no refused look', () => {
	it.each<{ kind: string; decision: string }>([
		{ kind: 'think', decision: 'allow' },
		{ kind: 'edit', decision: 'reject' },
		{ kind: 'delete', decision: 'reject' },
		{ kind: 'move', decision: 'reject' },
		{ kind: 'fetch', decision: 'reject' },
		{ kind: 'switch_mode', decision: 'reject' },
		{ kind: 'other', decision: 'reject' },
	])('$kind naming a file inside -> $decision', ({ kind, decision }) => {
		const { repository } = judgedFoldersOf()
		const request = lookOf({ kind, locations: [join(repository, 'src', 'ended.ts')] })

		expect(ruledOf({ repository, requests: [request] })).toEqual({
			decisions: [decision],
			refused: 0,
		})
	})
})

describe('judgementRuleOf: any other request naming no location -> the same answer, no refused look', () => {
	it.each<{ kind: string; rawInput: Record<string, string>; decision: string }>([
		...[
			['think', 'allow'],
			['edit', 'reject'],
			['delete', 'reject'],
			['move', 'reject'],
			['fetch', 'reject'],
			['switch_mode', 'reject'],
			['other', 'reject'],
		].map(([kind, decision]) => ({ kind, rawInput: { path: 'src/ended.ts' }, decision })),
		{ kind: 'execute', rawInput: { cmd: 'touch x' }, decision: 'reject' },
	])('$kind -> $decision', ({ kind, rawInput, decision }) => {
		const { repository } = judgedFoldersOf()
		const request = lookOf({ kind, rawInput })

		expect(ruledOf({ repository, requests: [request] })).toEqual({
			decisions: [decision],
			refused: 0,
		})
	})
})

describe('judgementRuleOf: a request that states no kind -> refused and counted as a look', () => {
	it.each<{ name: string; kind?: null }>([
		{ name: 'a request that states no kind' },
		{ name: 'a request whose kind is null', kind: null },
	])('$name -> reject', ({ kind }) => {
		const { repository } = judgedFoldersOf()
		const request = lookOf({ kind, rawInput: { path: 'src/ended.ts' } })

		expect(ruledOf({ repository, requests: [request] })).toEqual({
			decisions: ['reject'],
			refused: 1,
		})
	})
})

describe('judgementRuleOf: requests one after another -> the refused looks add up', () => {
	it('two refused among allowed and rejected ones', () => {
		const { repository, elsewhere } = judgedFoldersOf()
		const requests = [
			lookOf({ kind: 'search', rawInput: { pattern: 'a' } }),
			lookOf({ kind: 'read', locations: [join(elsewhere, 'secret.txt')] }),
			lookOf({ kind: 'execute', rawInput: { command: 'git status' } }),
			lookOf({ kind: 'search', rawInput: { path: elsewhere } }),
			lookOf({ kind: 'read', locations: [join(repository, 'src', 'ended.ts')] }),
		]

		expect(ruledOf({ repository, requests })).toEqual({
			decisions: ['allow', 'reject', 'reject', 'reject', 'allow'],
			refused: 2,
		})
	})
})
