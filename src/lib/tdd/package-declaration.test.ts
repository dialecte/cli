/** Which declaration counts for a lot: the lot base's, else the worktree's, or why neither reads. */
import {
	API_PAGE,
	BASE_DECLARATION,
	BASE_DIALECTE,
	BASE_UNREAD_NOTE,
	LOT_DECLARATION,
} from '../../../test/package-declaration-lot.constants.ts'
import {
	baseUnreadLot,
	brokenWorktreeLot,
	commitAll,
	editedLot,
	editedLotFromHead,
	folderPackageLot,
	lotBranch,
	manifestText,
	newPackageLot,
	unbornLot,
	unresolvedBaseLot,
} from '../../../test/package-declaration-lot.ts'
import { writeFiles } from '../../../test/scratch-repository.ts'
import { readPackageDeclaration } from './package-declaration.ts'

import { describe, expect, it } from 'vitest'

import type { DeclarationLot } from '../../../test/package-declaration-lot.types.ts'

type Row = {
	row: string
	setUp: () => DeclarationLot
	read: unknown
}

describe('readPackageDeclaration', () => {
	it.each<Row>([
		{
			row: 'a committed edit in the lot → the base declaration',
			setUp: () => editedLot({ committed: true }),
			read: { declaration: BASE_DECLARATION },
		},
		{
			row: 'an uncommitted edit in the lot → the base declaration',
			setUp: () => editedLot({ committed: false }),
			read: { declaration: BASE_DECLARATION },
		},
		{
			row: '--base HEAD over a committed edit, the lot base resolving → the base declaration',
			setUp: editedLotFromHead,
			read: { declaration: BASE_DECLARATION },
		},
		{
			row: 'a base that does not read → the worktree declaration, with a line saying so',
			setUp: baseUnreadLot,
			read: { declaration: LOT_DECLARATION, note: expect.stringMatching(BASE_UNREAD_NOTE) },
		},
		{
			row: 'a package the base does not hold → the worktree declaration',
			setUp: newPackageLot,
			read: { declaration: LOT_DECLARATION },
		},
		{
			row: 'a package in a folder → its own base declaration, paths from its root',
			setUp: folderPackageLot,
			read: {
				declaration: {
					...BASE_DECLARATION,
					generatedDocs: ['doc/base.md', 'skills/demo/references/api.json'],
				},
			},
		},
		{
			row: 'no commit yet → the worktree declaration',
			setUp: unbornLot,
			read: { declaration: LOT_DECLARATION },
		},
		{
			row: 'a worktree package.json that does not parse → unread, naming the file',
			setUp: brokenWorktreeLot,
			read: { unread: { text: expect.stringContaining('package.json') } },
		},
		{
			row: 'a lot base that cannot be resolved, no --base → unread, naming the flag',
			setUp: () => unresolvedBaseLot({}),
			read: { unread: { text: expect.stringContaining('--base') } },
		},
		{
			row: 'a lot base that cannot be resolved, --base main → the declaration at main',
			setUp: () => unresolvedBaseLot({ ref: 'main' }),
			read: { declaration: BASE_DECLARATION },
		},
	])('$row', (row) => {
		expect(readPackageDeclaration(row.setUp())).toEqual(row.read)
	})

	it('api pages at the base and one added by the lot → the api.json beside the base api pages only, with the declared docs', () => {
		const root = lotBranch({
			files: {
				'package.json': manifestText(BASE_DIALECTE),
				'skills/demo/references/api.md': API_PAGE,
				'skills/plain/SKILL.md': 'Plain.\n',
				'skills/demo/evals/x.md': API_PAGE,
				'doc/api.md': API_PAGE,
			},
		})
		writeFiles({ root, files: { 'skills/added/SKILL.md': API_PAGE } })
		commitAll(root)

		expect(readPackageDeclaration({ root })).toEqual({
			declaration: {
				...BASE_DECLARATION,
				generatedDocs: ['doc/base.md', 'skills/demo/references/api.json'],
			},
		})
	})
})
