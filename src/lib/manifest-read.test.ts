/**
 * The one reader of a package.json: the manifest, or why it cannot be read, in the cli's own words; a root without one
 * is the empty manifest with no origin, never a failed read.
 */
import { join } from 'node:path'

import { temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { manifestOfText, manifestRefusalOf, readManifest, readPackageJson } from './package-json.ts'

import { describe, expect, it } from 'vitest'

import type { ManifestProblem } from './package-json.types.ts'

/** A folder whose package.json holds `text`. */
function rootHolding(text: string): string {
	const root = temporaryFolder('dialecte-manifest-')
	writeFiles({ root, files: { 'package.json': text } })
	return root
}

const NOT_AN_OBJECT = {
	problem: { kind: 'not-an-object' },
	words: 'it is no JSON object',
} as const

/** The answer for a checked field that has not the shape `shape`. */
function wrongField(params: { field: string; shape: string }): {
	problem: ManifestProblem
	words: string
} {
	const { field, shape } = params
	return { problem: { kind: 'wrong-field', field, shape }, words: `"${field}" must be ${shape}` }
}

/** Every text that cannot be read: why, and the words of its sentence. */
const UNREAD: Record<string, { text: string; problem: ManifestProblem; words: string }> = {
	'no JSON': { text: '{ not json\n', problem: { kind: 'unparsable' }, words: 'it is not JSON' },
	'an empty file': { text: '', problem: { kind: 'unparsable' }, words: 'it is not JSON' },
	'a list': { text: '[]\n', ...NOT_AN_OBJECT },
	null: { text: 'null\n', ...NOT_AN_OBJECT },
	'a number': { text: '3\n', ...NOT_AN_OBJECT },
	'a text': { text: '"x"\n', ...NOT_AN_OBJECT },
	'a name that is a number': {
		text: '{ "name": 3 }\n',
		...wrongField({ field: 'name', shape: 'a text' }),
	},
	'a dialecte that is a number': {
		text: '{ "name": "demo", "dialecte": 3 }\n',
		...wrongField({ field: 'dialecte', shape: 'an object' }),
	},
	'a dialecte that is null': {
		text: '{ "name": "demo", "dialecte": null }\n',
		...wrongField({ field: 'dialecte', shape: 'an object' }),
	},
	'a base branch that is a list': {
		text: '{ "dialecte": { "baseBranch": ["main"] } }\n',
		...wrongField({ field: 'dialecte.baseBranch', shape: 'a branch name' }),
	},
	'a risk that is a list': {
		text: '{ "dialecte": { "risk": ["src/**"] } }\n',
		...wrongField({ field: 'dialecte.risk', shape: 'an object' }),
	},
	'shared areas that are a text': {
		text: '{ "dialecte": { "risk": { "high": "src/**" } } }\n',
		...wrongField({ field: 'dialecte.risk.high', shape: 'a list of globs' }),
	},
	'shared areas holding a number': {
		text: '{ "dialecte": { "risk": { "high": ["src/**", 3] } } }\n',
		...wrongField({ field: 'dialecte.risk.high', shape: 'a list of globs' }),
	},
	'a tdd that is a text': {
		text: '{ "dialecte": { "tdd": "src/test" } }\n',
		...wrongField({ field: 'dialecte.tdd', shape: 'an object' }),
	},
	'production folders that are a text': {
		text: '{ "dialecte": { "tdd": { "production": "src/test" } } }\n',
		...wrongField({ field: 'dialecte.tdd.production', shape: 'a list of folders' }),
	},
}

/** Every text that reads, a field with its own reader rule left to that rule. */
const READ: Record<string, { text: string; manifest: unknown }> = {
	'an empty object': { text: '{}\n', manifest: {} },
	'every checked field of its shape': {
		text: '{ "name": "demo", "dialecte": { "baseBranch": "main", "risk": { "high": ["src/**"] }, "tdd": { "production": ["src/test"] } } }\n',
		manifest: {
			name: 'demo',
			dialecte: {
				baseBranch: 'main',
				risk: { high: ['src/**'] },
				tdd: { production: ['src/test'] },
			},
		},
	},
	'a gate that is a list, which the gate config refuses': {
		text: '{ "dialecte": { "gate": [] } }\n',
		manifest: { dialecte: { gate: [] } },
	},
}

describe('readManifest', () => {
	it.each(Object.entries(UNREAD))(
		'a package.json holding %s -> unread, the reason in the words of the cli',
		(_name, { text, problem, words }) => {
			const root = rootHolding(text)
			const path = join(root, 'package.json')

			expect(readManifest({ root })).toEqual({
				unread: { path, problem, text: `${path} cannot be read: ${words}` },
			})
		},
	)

	it.each(Object.entries(READ))(
		'a package.json holding %s -> the manifest as written',
		(_name, { text, manifest }) => {
			expect(readManifest({ root: rootHolding(text) })).toEqual({
				manifest,
				origin: 'package.json',
			})
		},
	)

	it('no package.json -> the empty manifest with origin none', () => {
		expect(readManifest({ root: temporaryFolder('dialecte-manifest-') })).toEqual({
			manifest: {},
			origin: 'none',
		})
	})
})

describe('manifestOfText', () => {
	it.each(Object.entries(UNREAD))(
		'a text holding %s -> unread, the path as handed',
		(_name, { text, problem, words }) => {
			const path = 'main:package.json'

			expect(manifestOfText({ text, path })).toEqual({
				unread: { path, problem, text: `main:package.json cannot be read: ${words}` },
			})
		},
	)

	it.each(Object.entries(READ))(
		'a text holding %s -> the manifest as written',
		(_name, { text, manifest }) => {
			expect(manifestOfText({ text, path: 'main:package.json' })).toEqual({ manifest })
		},
	)
})

describe('manifestRefusalOf', () => {
	it('an unread package.json -> its sentence, then the route', () => {
		const text = 'main:package.json cannot be read: it is not JSON'

		expect(
			manifestRefusalOf({
				unread: { path: 'main:package.json', problem: { kind: 'unparsable' }, text },
			}),
		).toBe('main:package.json cannot be read: it is not JSON; fix it, then run the command again')
	})
})

describe('readPackageJson', () => {
	it.each(Object.entries(UNREAD))(
		'a package.json holding %s -> throws the manifest sentence and its route',
		(_name, { text, words }) => {
			const root = rootHolding(text)

			expect(() => readPackageJson(root)).toThrow(
				new Error(
					`${join(root, 'package.json')} cannot be read: ${words}; fix it, then run the command again`,
				),
			)
		},
	)
})
