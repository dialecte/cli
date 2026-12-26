/**
 * `permissionRuleOf`: a permission request answered by its kind, the station's access and where its paths are.
 * M-7 is the whole matrix with an identity path walk; M-9 runs the real walk on real folders and links.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { permissionRuleOf } from './permission-rule.ts'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { PermissionRequest, StationAccess } from '../runner.types.ts'

let base = ''
let worktree = ''
let lotFolder = ''
let elsewhere = ''

beforeAll(() => {
	base = realpathSync.native(mkdtempSync(join(tmpdir(), 'dialecte-permission-rule-')))
	worktree = join(base, 'worktree')
	lotFolder = join(base, 'lot')
	elsewhere = join(base, 'elsewhere')
	for (const folder of [join(worktree, 'src'), lotFolder, elsewhere]) {
		mkdirSync(folder, { recursive: true })
	}
	writeFileSync(join(elsewhere, 'secret.txt'), 'secret')
	symlinkSync(elsewhere, join(worktree, 'link'))
	symlinkSync(join(elsewhere, 'missing'), join(worktree, 'dangling'))
})

afterAll(() => {
	rmSync(base, { recursive: true, force: true })
})

function requestOf(params: { kind?: string; locations?: string[] }): PermissionRequest {
	return {
		sessionId: 'session-a',
		toolCall: {
			title: 'a tool',
			...(params.kind !== undefined && { kind: params.kind }),
			...(params.locations !== undefined && {
				locations: params.locations.map((path) => ({ path })),
			}),
		},
		options: [],
	}
}

const ACCESSES: StationAccess[] = ['read', 'review', 'edit']

describe('permissionRuleOf: the whole kind x access x locations matrix, identity path walk (M-7)', () => {
	it('every kind, access and location set -> the answer of the design table', () => {
		// per kind (none = no kind at all): the answers for read, review, edit access; each lists, in order, the
		// locations: none named, inside the worktree, inside the lot folder, outside, one inside and one outside
		const kinds = [
			'think',
			'read',
			'search',
			'edit',
			'delete',
			'move',
			'execute',
			'fetch',
			'switch_mode',
			'other',
			undefined,
		]
		const expected = [
			[
				'allow allow allow allow allow',
				'allow allow allow allow allow',
				'allow allow allow allow allow',
			],
			['ask allow allow ask ask', 'ask allow allow ask ask', 'ask allow allow ask ask'],
			['ask allow allow ask ask', 'ask allow allow ask ask', 'ask allow allow ask ask'],
			[
				'reject reject reject reject reject',
				'reject reject reject reject reject',
				'ask allow ask ask ask',
			],
			[
				'reject reject reject reject reject',
				'reject reject reject reject reject',
				'ask allow ask ask ask',
			],
			[
				'reject reject reject reject reject',
				'reject reject reject reject reject',
				'ask allow ask ask ask',
			],
			['ask ask ask ask ask', 'ask ask ask ask ask', 'ask ask ask ask ask'],
			['ask ask ask ask ask', 'ask ask ask ask ask', 'ask ask ask ask ask'],
			['ask ask ask ask ask', 'ask ask ask ask ask', 'ask ask ask ask ask'],
			['ask ask ask ask ask', 'ask ask ask ask ask', 'ask ask ask ask ask'],
			['ask ask ask ask ask', 'ask ask ask ask ask', 'ask ask ask ask ask'],
		]
		const inside = join(worktree, 'src', 'a.ts')
		const brief = join(lotFolder, 'brief.json')
		const outside = join(elsewhere, 'x.txt')
		expect(
			kinds.map((kind) =>
				ACCESSES.map((access) => {
					const rule = permissionRuleOf({
						access,
						worktree,
						lotFolder,
						resolve: (path) => path,
					})
					return [undefined, [inside], [brief], [outside], [inside, outside]]
						.map((locations) =>
							rule({
								request: requestOf({
									...(kind !== undefined && { kind }),
									...(locations && { locations }),
								}),
							}),
						)
						.join(' ')
				}),
			),
		).toEqual(expected)
	})
})

describe('permissionRuleOf: the real path walk on real folders and links (M-9)', () => {
	it.each<{
		name: string
		kind: string
		path: () => string
		answer: 'allow' | 'ask'
	}>([
		{
			name: 'a link inside the worktree pointing outside, read -> ask',
			kind: 'read',
			path: () => join(worktree, 'link', 'secret.txt'),
			answer: 'ask',
		},
		{
			name: 'a not yet existing file under a real worktree folder, edit -> allow',
			kind: 'edit',
			path: () => join(worktree, 'src', 'new.ts'),
			answer: 'allow',
		},
		{
			name: 'a relative path, edit -> ask',
			kind: 'edit',
			path: () => 'src/a.ts',
			answer: 'ask',
		},
		{
			name: 'a dangling link to a missing outside path, edit -> ask',
			kind: 'edit',
			path: () => join(worktree, 'dangling'),
			answer: 'ask',
		},
		{
			name: 'a path with a .. segment through a link, edit -> ask',
			kind: 'edit',
			path: () => `${worktree}/link/../y`,
			answer: 'ask',
		},
	])('$name', ({ kind, path, answer }) => {
		expect(
			permissionRuleOf({ access: 'edit', worktree, lotFolder })({
				request: requestOf({ kind, locations: [path()] }),
			}),
		).toBe(answer)
	})

	it.skipIf(process.platform === 'win32')(
		'a link whose name holds a backslash, pointing outside, read -> ask',
		() => {
			symlinkSync(elsewhere, join(worktree, 'back\\slash'))

			const answer = permissionRuleOf({ access: 'edit', worktree, lotFolder })({
				request: requestOf({
					kind: 'read',
					locations: [join(worktree, 'back\\slash', 'secret.txt')],
				}),
			})

			expect(answer).toBe('ask')
		},
	)
})
