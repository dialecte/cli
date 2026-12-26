/** Which folders are another checkout of the running cli's own repository: a git fact, never a package name. */
import { symlinkSync } from 'node:fs'
import { join } from 'node:path'

import { CLI_SHAPED_PACKAGE_JSON } from '../../../test/ci-package.constants.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../../test/scratch-checks.constants.ts'
import {
	cloneRepository,
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { isSiblingCheckout } from './sibling-checkout.ts'

import { describe, expect, it } from 'vitest'

type Folders = { root: string; runningPackage: string }

function cliRepository(): string {
	return createScratchRepository({ 'package.json': CLI_SHAPED_PACKAGE_JSON })
}

function linkedWorktreeOf(params: { main: string; branch: string }): string {
	const path = join(temporaryFolder('dialecte-sibling-'), params.branch)
	git({ root: params.main, args: ['worktree', 'add', '-q', '-b', params.branch, path] })
	return path
}

function mainAndItsWorktree(): Folders {
	const main = cliRepository()
	return { runningPackage: main, root: linkedWorktreeOf({ main, branch: 'lot' }) }
}

function twoWorktrees(): Folders {
	const main = cliRepository()
	return {
		runningPackage: linkedWorktreeOf({ main, branch: 'running' }),
		root: linkedWorktreeOf({ main, branch: 'judged' }),
	}
}

function sameFolder(): Folders {
	const main = cliRepository()
	return { runningPackage: main, root: main }
}

function aClone(): Folders {
	const main = cliRepository()
	const into = join(temporaryFolder('dialecte-sibling-'), 'clone')
	return { runningPackage: main, root: cloneRepository({ origin: main, into }) }
}

function anotherRepositoryWithTheName(): Folders {
	return { runningPackage: cliRepository(), root: cliRepository() }
}

function aNestedPackageOfAWorktree(): Folders {
	const { runningPackage, root } = mainAndItsWorktree()
	const nested = join(root, 'packages/nested')
	writeFiles({ root: nested, files: { 'package.json': CLI_SHAPED_PACKAGE_JSON } })
	return { runningPackage, root: nested }
}

function aCliInstalledInTheJudgedPackage(): Folders {
	const root = cliRepository()
	const runningPackage = join(root, 'node_modules/@dialecte/cli')
	writeFiles({ root: runningPackage, files: { 'package.json': CLI_SHAPED_PACKAGE_JSON } })
	return { runningPackage, root }
}

function aCliLinkedThereFromItsCheckout(): Folders {
	const checkout = cliRepository()
	const root = cliRepository()
	writeFiles({ root, files: { 'node_modules/@dialecte/.keep': '' } })
	const runningPackage = join(root, 'node_modules/@dialecte/cli')
	symlinkSync(checkout, runningPackage, 'junction')
	return { runningPackage, root }
}

function noGit(): Folders {
	const runningPackage = temporaryFolder('dialecte-sibling-')
	const root = temporaryFolder('dialecte-sibling-')
	writeFiles({ root: runningPackage, files: { 'package.json': CLI_SHAPED_PACKAGE_JSON } })
	writeFiles({ root, files: { 'package.json': CLI_SHAPED_PACKAGE_JSON } })
	return { runningPackage, root }
}

function aCheckoutAndARootWithoutGit(): Folders {
	const root = temporaryFolder('dialecte-sibling-')
	writeFiles({ root, files: { 'package.json': CLI_SHAPED_PACKAGE_JSON } })
	return { runningPackage: cliRepository(), root }
}

describe('isSiblingCheckout', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it.each([
		{ name: 'the main checkout running, its linked worktree judged', folders: mainAndItsWorktree },
		{ name: 'two linked worktrees', folders: twoWorktrees },
	])('$name → true', ({ folders }) => {
		expect(isSiblingCheckout(folders())).toBe(true)
	})

	it.each([
		{ name: 'the same folder', folders: sameFolder },
		{ name: 'a clone', folders: aClone },
		{ name: "another repository with the cli's name", folders: anotherRepositoryWithTheName },
		{ name: 'a nested package folder of a worktree', folders: aNestedPackageOfAWorktree },
		{
			name: 'a cli in the node_modules of the judged package',
			folders: aCliInstalledInTheJudgedPackage,
		},
		{ name: 'a cli linked there from its own checkout', folders: aCliLinkedThereFromItsCheckout },
		{ name: 'folders git cannot read', folders: noGit },
		{ name: 'a root without git, a real checkout running', folders: aCheckoutAndARootWithoutGit },
	])('$name → false', ({ folders }) => {
		expect(isSiblingCheckout(folders())).toBe(false)
	})
})
