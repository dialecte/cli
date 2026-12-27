/**
 * `permissionRuleOf`: a permission request answered by its kind, the station's access and where its paths are.
 * M-7 is the whole matrix with an identity path walk; M-9 runs the real walk on real folders and links.
 */
import { existsSync, mkdirSync, rmSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'

import {
	ABOVE_AND_MOVE_CASES,
	ACCESSES,
	ALLOW,
	EDITING,
	HELD,
	IGNORED_POINTS,
	linkedWorktreeOf,
	LOCKED_MOVE_CASES,
	moveAnswerOf,
	namedLinkWorktreeOf,
	permissionFoldersOf,
	requestOf,
	REVIEWING,
	writeAnswerOf,
} from './__tests__/command-kit.ts'
import { permissionRuleOf, protectedFoldersOf } from './permission-rule.ts'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

let base = ''
let worktree = ''
let lotFolder = ''
let elsewhere = ''

beforeAll(() => {
	;({ base, worktree, lotFolder, elsewhere } = permissionFoldersOf())
})
afterAll(() => {
	rmSync(base, { recursive: true, force: true })
})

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
				'ask ask ask ask ask',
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
						station: 'reviewer',
						protectedFolders: [],
						worktree,
						lotFolder,
						resolve: (path) => path,
					})
					return [undefined, [inside], [brief], [outside], [inside, outside]]
						.map(
							(locations) =>
								rule({
									request: requestOf({
										...(kind !== undefined && { kind }),
										...(locations && { locations }),
									}),
								}).decision,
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
		const rule = permissionRuleOf({ ...EDITING, worktree, lotFolder })

		expect(rule({ request: requestOf({ kind, locations: [path()] }) }).decision).toBe(answer)
	})

	it.skipIf(process.platform === 'win32')(
		'a link whose name holds a backslash, pointing outside, read -> ask',
		() => {
			symlinkSync(elsewhere, join(worktree, 'back\\slash'))

			const answer = permissionRuleOf({ ...EDITING, worktree, lotFolder })({
				request: requestOf({
					kind: 'read',
					locations: [join(worktree, 'back\\slash', 'secret.txt')],
				}),
			})

			expect(answer.decision).toBe('ask')
		},
	)
})

describe('permissionRuleOf: an execute request -> the station command decision', () => {
	it.each<[string, 'test-writer' | undefined, () => unknown, 'allow' | 'ask', string]>([
		[
			'git status on a reviewer',
			undefined,
			() => ({ command: 'git status' }),
			'allow',
			'git-status',
		],
		[
			'ls of a lot folder file',
			undefined,
			() => ({ command: `ls ${lotFolder}/brief.json` }),
			'allow',
			'ls',
		],
		['pwd on a test-writer', 'test-writer', () => ({ command: 'pwd' }), 'allow', 'pwd'],
		[
			'git status on a test-writer',
			'test-writer',
			() => ({ command: 'git status' }),
			'ask',
			'no-rule',
		],
		['a piped command', undefined, () => ({ command: 'git status | cat' }), 'ask', 'not-plain'],
		['an extra input key', undefined, () => ({ command: 'pwd', timeout: 1 }), 'ask', 'extra-input'],
		[
			'git diff of an existing folder',
			undefined,
			() => ({ command: 'git diff src' }),
			'ask',
			'operand-shape',
		],
		['no input', undefined, () => undefined, 'ask', 'not-plain'],
		[
			'ls of a link to outside',
			undefined,
			() => ({ command: 'ls link' }),
			'ask',
			'operand-outside',
		],
		['ls of a parent path', undefined, () => ({ command: 'ls ../x' }), 'ask', 'operand-outside'],
	])('%s', (_name, station, rawInput, decision, because) => {
		const params = station === undefined ? REVIEWING : EDITING
		const rule = permissionRuleOf({ ...params, worktree, lotFolder })
		const request = requestOf({ kind: 'execute' })
		request.toolCall = { ...request.toolCall, rawInput: rawInput() }

		expect(rule({ request })).toStrictEqual({ decision, because })
	})

	it('a read inside the worktree -> allowed with no reason, as before', () => {
		const rule = permissionRuleOf({ ...REVIEWING, worktree, lotFolder })

		expect(
			rule({ request: requestOf({ kind: 'read', locations: [join(worktree, 'src', 'a.ts')] }) }),
		).toStrictEqual(ALLOW)
	})
})

describe('permissionRuleOf: a write to a path the listed commands load -> held', () => {
	it.each<{
		name: string
		kind?: string
		folder?: string
		paths: readonly string[]
		answer?: object
	}>([
		{ name: 'the git config', paths: ['.git/config'] },
		{ name: 'the git folder in capitals', paths: ['.GIT/x'] },
		{ name: 'a git folder name with a code point git ignores', paths: ['.g\u200cit/x'] },
		{ name: 'a nested node_modules', paths: ['a/node_modules/x'] },
		{ name: 'a nested .npmrc', paths: ['pkg/.npmrc'] },
		{ name: 'a file under the hooks folder', paths: ['.husky/_/x'] },
		{ name: 'the hooks folder in capitals', paths: ['.HUSKY/_/x'] },
		{ name: 'a compatibility spelling of node_modules', paths: ['node_module\u017f/x'] },
		{ name: 'a path through a link to .git', paths: ['gitlink/config'] },
		{ name: 'the second of two locations', paths: ['src/x.ts', '.git/x'] },
		{ name: 'a move into .git', kind: 'move', paths: ['src/x.ts', '.git/x'] },
		{ name: 'a delete in .git', kind: 'delete', paths: ['.git/x'] },
		{ name: 'a move out of .git', kind: 'move', paths: ['.git/x', 'src/x.ts'] },
		{ name: 'a move onto the hooks folder', kind: 'move', paths: ['src/hooks', '.husky/_'] },
		{ name: 'the git folder itself', paths: ['.git'] },
		{ name: 'a protected folder with a capital', folder: '.Hooks', paths: ['.Hooks/x'] },
		{ name: 'a .npmrc in capitals', paths: ['pkg/.NPMRC'] },
		{ name: 'a folder that only starts like the hooks one', paths: ['.husky/_x/y'], answer: ALLOW },
		{ name: 'a source file', paths: ['src/x.ts'], answer: ALLOW },
		{ name: 'a file that only names node_modules', paths: ['docs/node_modules.md'], answer: ALLOW },
		{ name: 'a file that only names .npmrc', paths: ['src/.npmrc.md'], answer: ALLOW },
	])('$name', ({ kind = 'edit', folder = '.husky/_', paths, answer = HELD }) => {
		mkdirSync(join(worktree, '.git'), { recursive: true })
		if (!existsSync(join(worktree, 'gitlink'))) {
			symlinkSync(join(worktree, '.git'), join(worktree, 'gitlink'))
		}
		const protectedFolders = [join(worktree, folder)]
		const rule = permissionRuleOf({ ...EDITING, protectedFolders, worktree, lotFolder })
		const locations = paths.map((path) => `${worktree}/${path}`)

		expect(rule({ request: requestOf({ kind, locations }) })).toStrictEqual(answer)
	})

	it('a git folder name with any other code point git ignores -> held', () => {
		const rule = permissionRuleOf({ ...EDITING, worktree, lotFolder })

		expect(
			IGNORED_POINTS.map((point) =>
				rule({ request: requestOf({ kind: 'edit', locations: [`${worktree}/.g${point}it/x`] }) }),
			),
		).toStrictEqual(IGNORED_POINTS.map(() => HELD))
	})

	it.each<{ name: string; link: string; target: string; written: string }>([
		{ name: 'node_modules', link: 'node_modules', target: 'deps', written: 'node_modules/x' },
		{ name: '.npmrc', link: '.npmrc', target: 'src/npmrc', written: '.npmrc' },
	])('a write by a $name that is a link to another name -> held', ({ link, target, written }) => {
		const real = namedLinkWorktreeOf({ base, link, target })

		expect(
			writeAnswerOf({ at: real, path: join(real, written), folders: [], lotFolder }),
		).toStrictEqual(HELD)
	})

	it('a review access write to .git -> rejected by the matrix, not held', () => {
		const rule = permissionRuleOf({ ...REVIEWING, worktree, lotFolder })

		expect(
			rule({ request: requestOf({ kind: 'edit', locations: [`${worktree}/.git/x`] }) }),
		).toStrictEqual({ decision: 'reject' })
	})
})

describe('permissionRuleOf: above a protected path, or a move of no plain file -> held', () => {
	it.each(ABOVE_AND_MOVE_CASES)('$name', (row) => {
		expect(moveAnswerOf({ ...row, base, lotFolder })).toStrictEqual(row.answer)
	})
	it.skipIf(process.getuid?.() === 0).each(LOCKED_MOVE_CASES)('$name', (row) => {
		expect(moveAnswerOf({ ...row, base, lotFolder })).toStrictEqual(row.answer)
	})
})

describe('protectedFoldersOf: the hooks folder in both its spellings', () => {
	it.each<{ name: string; written: string }>([
		{
			name: 'a write by the real folder of a linked hooks folder',
			written: 'tools/hooks/post-index-change',
		},
		{ name: 'a write by the linked hooks folder', written: '.husky/_/post-index-change' },
	])('$name -> held', ({ written }) => {
		const { real } = linkedWorktreeOf(base)
		mkdirSync(join(real, 'tools', 'hooks'), { recursive: true })
		mkdirSync(join(real, '.husky'))
		symlinkSync(join(real, 'tools', 'hooks'), join(real, '.husky', '_'))
		const hooks = join(real, '.husky', '_')

		expect(
			writeAnswerOf({
				at: real,
				path: join(real, written),
				folders: protectedFoldersOf({ worktree: real, hooksFolderAt: () => hooks }),
				lotFolder,
			}),
		).toStrictEqual(HELD)
	})

	it.each<{ name: string; hooksBy: 'real' | 'linked'; worktreeBy: 'real' | 'linked' }>([
		{
			name: 'the folder by its real path, the worktree through a link',
			hooksBy: 'real',
			worktreeBy: 'linked',
		},
		{
			name: 'the folder through a link, the worktree by its real path',
			hooksBy: 'linked',
			worktreeBy: 'real',
		},
	])('$name, a write by the worktree spelling -> held', ({ hooksBy, worktreeBy }) => {
		const spellings = linkedWorktreeOf(base)
		mkdirSync(join(spellings.real, 'hooks'))
		const at = spellings[worktreeBy]
		const hooks = join(spellings[hooksBy], 'hooks')

		expect(
			writeAnswerOf({
				at,
				path: join(at, 'hooks', 'x'),
				folders: protectedFoldersOf({ worktree: at, hooksFolderAt: () => hooks }),
				lotFolder,
			}),
		).toStrictEqual(HELD)
	})

	it('a folder not made yet -> the folder as given and by its real path', () => {
		const { real, linked } = linkedWorktreeOf(base)
		const hooks = join(linked, 'hooks')

		expect(protectedFoldersOf({ worktree: linked, hooksFolderAt: () => hooks })).toEqual([
			hooks,
			join(real, 'hooks'),
		])
	})

	it('a dangling hooks link -> hooks-folder-unreadable, the folder has no real path', () => {
		const { real } = linkedWorktreeOf(base)
		const hooks = join(real, 'hooks')
		symlinkSync(join(real, 'missing'), hooks)

		expect(protectedFoldersOf({ worktree: real, hooksFolderAt: () => hooks })).toEqual({
			refusal: 'hooks-folder-unreadable',
			line: `the hooks folder of the worktree ${real} could not be read: ${hooks} has no real path`,
		})
	})

	it('a reader that refuses -> its refusal', () => {
		const refusal = { refusal: 'settings-refused', line: 'a line' } as const

		expect(protectedFoldersOf({ worktree, hooksFolderAt: () => refusal })).toEqual(refusal)
	})

	it('a worktree with no folder, the reader answering nothing -> no folder', () => {
		expect(
			protectedFoldersOf({ worktree: join(base, 'none'), hooksFolderAt: () => undefined }),
		).toEqual([])
	})
})
