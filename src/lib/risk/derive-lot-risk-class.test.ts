/** `deriveLotRiskClass`: a store lot's class is derived against its lot base read from git, never the base recorded at its start. */
import { createBriefWorkspace, writeStoreLot } from '../../../test/brief-workspace.ts'
import { addWorktreeFolder } from '../../../test/lot-stores.ts'
import { commitFiles } from '../../../test/rules-lot-worktree.ts'
import { git } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { recordBaseDeclared } from '../design/base-declared.ts'
import { deriveLotRiskClass } from './derive-lot-risk-class.ts'

import { describe, expect, it } from 'vitest'

const LOT_NAME = '0090-repo-risk'
const RISKY_FILE = 'src/risky/rule.ts'
const OWN_RISKY_FILE = 'src/risky/own.ts'
const RELEASED_RISKY_FILE = 'src/risky/released.ts'
const RELEASE_TAG = 'demo-package@v0.2.0'

describe('deriveLotRiskClass: the lot base', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it('a lot rebased onto a main that added a file of a declared high area since the cut → derived against the fork point: high for its own file of the area, the file main added no reason', () => {
		const workspace = createBriefWorkspace()
		const { repository } = workspace
		commitFiles({
			root: repository,
			files: {
				'package.json': `${JSON.stringify({ name: 'demo-package', dialecte: { risk: { high: ['src/risky/**'] } } })}\n`,
			},
			message: 'chore: package',
		})
		const cut = git({ root: repository, args: ['rev-parse', 'HEAD'] }).trim()
		const worktree = addWorktreeFolder({ workspace, folderName: LOT_NAME })
		commitFiles({
			root: worktree,
			files: { [OWN_RISKY_FILE]: 'export {}\n' },
			message: 'feat: own',
		})
		commitFiles({
			root: repository,
			files: { [RISKY_FILE]: 'export {}\n' },
			message: 'feat: risky',
		})
		git({ root: worktree, args: ['rebase', '-q', 'main'] })
		const folder = writeStoreLot({
			workspace,
			name: LOT_NAME,
			scope: ['src/'],
			worktree,
			repository,
			base: { ref: 'main', commit: cut },
		})

		const derivation = deriveLotRiskClass({ folder, cwd: worktree })

		expect({
			class: derivation?.class,
			reasonFiles: (derivation?.reasons ?? []).flatMap((reason) =>
				'file' in reason && typeof reason.file === 'string' ? [reason.file] : [],
			),
		}).toEqual({ class: 'high', reasonFiles: [OWN_RISKY_FILE] })
	})

	it('a lot with no base branch found (the tdd base is HEAD), a release tag on its own history → derived against the shared fallback, the tag: high for the file of the area it committed after the tag, not the one before', () => {
		const workspace = createBriefWorkspace()
		const { repository } = workspace
		commitFiles({
			root: repository,
			files: {
				'package.json': `${JSON.stringify({ name: 'demo-package', dialecte: { risk: { high: ['src/risky/**'] } } })}\n`,
			},
			message: 'chore: package',
		})
		const cut = git({ root: repository, args: ['rev-parse', 'HEAD'] }).trim()
		const worktree = addWorktreeFolder({ workspace, folderName: LOT_NAME })
		commitFiles({
			root: worktree,
			files: { [RELEASED_RISKY_FILE]: 'export {}\n' },
			message: 'feat: released',
		})
		git({ root: worktree, args: ['tag', RELEASE_TAG] })
		commitFiles({
			root: worktree,
			files: { [OWN_RISKY_FILE]: 'export {}\n' },
			message: 'feat: own',
		})
		git({ root: repository, args: ['branch', '-m', 'main', 'trunk'] })
		const folder = writeStoreLot({
			workspace,
			name: LOT_NAME,
			scope: ['src/'],
			worktree,
			repository,
			base: { ref: 'main', commit: cut },
		})

		const derivation = deriveLotRiskClass({ folder, cwd: worktree })

		expect({
			class: derivation?.class,
			reasonFiles: (derivation?.reasons ?? []).flatMap((reason) =>
				'file' in reason && typeof reason.file === 'string' ? [reason.file] : [],
			),
		}).toEqual({ class: 'high', reasonFiles: [OWN_RISKY_FILE] })
	})
})

const DECLARING_PACKAGE = `${JSON.stringify({ name: 'demo-package', dialecte: { risk: { high: ['src/risky/**'] } } })}\n`
const PLAIN_PACKAGE = `${JSON.stringify({ name: 'demo-package' })}\n`
const OTHER_PACKAGE = `${JSON.stringify({ name: 'demo-package', dialecte: { risk: { high: ['src/other/**'] } } })}\n`

describe(
	'deriveLotRiskClass: the shared areas a lot is held to',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it('S-6: a lot whose base declares nothing while the main checkout declares the area since the cut -> high for its own file of the area', () => {
			const workspace = createBriefWorkspace()
			const { repository } = workspace
			commitFiles({
				root: repository,
				files: { 'package.json': PLAIN_PACKAGE },
				message: 'chore: package',
			})
			const cut = git({ root: repository, args: ['rev-parse', 'HEAD'] }).trim()
			const worktree = addWorktreeFolder({ workspace, folderName: LOT_NAME })
			commitFiles({
				root: worktree,
				files: { [OWN_RISKY_FILE]: 'export {}\n' },
				message: 'feat: own',
			})
			commitFiles({
				root: repository,
				files: { 'package.json': DECLARING_PACKAGE },
				message: 'chore: declare the area',
			})
			const folder = writeStoreLot({
				workspace,
				name: LOT_NAME,
				scope: ['src/'],
				worktree,
				repository,
				base: { ref: 'main', commit: cut },
			})

			const derivation = deriveLotRiskClass({ folder, cwd: worktree })

			expect({
				class: derivation?.class,
				reasonFiles: (derivation?.reasons ?? []).flatMap((reason) =>
					'file' in reason && typeof reason.file === 'string' ? [reason.file] : [],
				),
			}).toEqual({ class: 'high', reasonFiles: [OWN_RISKY_FILE] })
		})

		it('S-7: a lot whose worktree and main checkout dropped the entry its base declares -> still high for its own file of the area, from the base alone', () => {
			const workspace = createBriefWorkspace()
			const { repository } = workspace
			commitFiles({
				root: repository,
				files: { 'package.json': DECLARING_PACKAGE },
				message: 'chore: package',
			})
			const cut = git({ root: repository, args: ['rev-parse', 'HEAD'] }).trim()
			const worktree = addWorktreeFolder({ workspace, folderName: LOT_NAME })
			commitFiles({
				root: worktree,
				files: { 'package.json': PLAIN_PACKAGE, [OWN_RISKY_FILE]: 'export {}\n' },
				message: 'feat: own, the entry dropped',
			})
			commitFiles({
				root: repository,
				files: { 'package.json': PLAIN_PACKAGE },
				message: 'chore: main drops the entry after the cut',
			})
			const folder = writeStoreLot({
				workspace,
				name: LOT_NAME,
				scope: ['src/'],
				worktree,
				repository,
				base: { ref: 'main', commit: cut },
			})

			const derivation = deriveLotRiskClass({ folder, cwd: worktree })

			expect({
				class: derivation?.class,
				reasonFiles: (derivation?.reasons ?? []).flatMap((reason) =>
					'file' in reason && typeof reason.file === 'string' ? [reason.file] : [],
				),
			}).toEqual({ class: 'high', reasonFiles: [OWN_RISKY_FILE] })
		})

		it('S-8: a lot whose start snapshot holds an area main dropped after the cut, rebased onto main, every live source declaring another area -> still high for its own file of the area, from the snapshot', () => {
			const workspace = createBriefWorkspace()
			const { repository } = workspace
			commitFiles({
				root: repository,
				files: { 'package.json': DECLARING_PACKAGE },
				message: 'chore: package',
			})
			const cut = git({ root: repository, args: ['rev-parse', 'HEAD'] }).trim()
			const worktree = addWorktreeFolder({ workspace, folderName: LOT_NAME })
			const folder = writeStoreLot({
				workspace,
				name: LOT_NAME,
				scope: ['src/'],
				worktree,
				repository,
				// the recorded base declares nothing: only the lot's snapshot holds the area
				base: { ref: 'main', commit: workspace.commit },
			})
			recordBaseDeclared({ lotFolder: folder, root: repository, ref: cut })
			commitFiles({
				root: worktree,
				files: { [OWN_RISKY_FILE]: 'export {}\n' },
				message: 'feat: own',
			})
			commitFiles({
				root: repository,
				files: { 'package.json': OTHER_PACKAGE },
				message: 'chore: main declares another area and drops the first',
			})
			git({ root: worktree, args: ['rebase', '-q', 'main'] })

			const derivation = deriveLotRiskClass({ folder, cwd: worktree })

			expect({
				class: derivation?.class,
				reasonFiles: (derivation?.reasons ?? []).flatMap((reason) =>
					'file' in reason && typeof reason.file === 'string' ? [reason.file] : [],
				),
			}).toEqual({ class: 'high', reasonFiles: [OWN_RISKY_FILE] })
		})
	},
)
