/** `permissionRuleOf`: a move of a plain file of the worktree that leaves it, on real files. */
import { rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { EDITING, permissionFoldersOf, requestOf } from './__tests__/command-kit.ts'
import { permissionRuleOf } from './permission-rule.ts'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

let base = ''
let worktree = ''
let lotFolder = ''
let elsewhere = ''

beforeAll(() => {
	;({ base, worktree, lotFolder, elsewhere } = permissionFoldersOf())
	writeFileSync(join(worktree, 'src', 'a.ts'), 'source')
	writeFileSync(join(lotFolder, 'brief.json'), '{}')
})
afterAll(() => {
	rmSync(base, { recursive: true, force: true })
})

describe('permissionRuleOf: a move that leaves the worktree -> asked', () => {
	it.each<{ name: string; target: () => string }>([
		{ name: 'onto an existing file outside it', target: () => join(elsewhere, 'secret.txt') },
		{
			name: 'onto an existing file of the lot folder',
			target: () => join(lotFolder, 'brief.json'),
		},
	])('a move of a plain file of the worktree $name', ({ target }) => {
		const rule = permissionRuleOf({ ...EDITING, worktree, lotFolder })
		const locations = [join(worktree, 'src', 'a.ts'), target()]

		expect(rule({ request: requestOf({ kind: 'move', locations }) })).toStrictEqual({
			decision: 'ask',
		})
	})
})
