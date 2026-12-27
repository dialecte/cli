/**
 * R21 (SGN-1 step 5): the scope guard's next is a line to run from the lot's main checkout, handed to whoever signs
 * the add (`--by <who>`), never a `--by lot-session` self-add.
 */
import { realpathSync } from 'node:fs'

import { createBriefWorkspace, writeStoreLot } from '../../../test/brief-workspace.ts'
import { landingLotOf } from '../../../test/landing-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { shellWord } from '../shell-quote.ts'
import { scopeGuardOf } from './scope-guard.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const LOT = '0001-repo-scoped'

type Lot = { lotFolder: string; name: string; main: string }

type Row = {
	title: string
	lotOf: () => Lot
	paths: string[]
	outside: string
	adds: string
}

/** A store lot of a repository in `repositoryFolder`, scoped to one file. */
function storeLotIn(repositoryFolder?: string): Lot {
	const workspace = createBriefWorkspace({ repositoryFolder })
	const lotFolder = writeStoreLot({ workspace, name: LOT, scope: ['src/in.ts'] })
	return { lotFolder, name: LOT, main: realpathSync(workspace.repository) }
}

function plainLot(): Lot {
	return storeLotIn()
}

function spacedLot(): Lot {
	return storeLotIn('my repo')
}

/** A lot with its own linked worktree: the line starts in the main checkout, not there. */
function lotWithWorktree(): Lot {
	const lot = landingLotOf({ scope: ['src/in.ts'] })
	return { lotFolder: lot.lotFolder, name: lot.name, main: realpathSync(lot.repository.root) }
}

const ROWS: Row[] = [
	{
		title: 'one outside path -> the add to run from the main checkout',
		lotOf: plainLot,
		paths: ['src/out.ts'],
		outside: 'src/out.ts',
		adds: "--add 'src/out.ts'",
	},
	{
		title: 'two outside paths -> one --add each, sorted',
		lotOf: plainLot,
		paths: ['src/b.ts', 'src/a.ts'],
		outside: 'src/a.ts, src/b.ts',
		adds: "--add 'src/a.ts' --add 'src/b.ts'",
	},
	{
		title: 'a lot with a linked worktree -> the main checkout, never the worktree',
		lotOf: lotWithWorktree,
		paths: ['src/out.ts'],
		outside: 'src/out.ts',
		adds: "--add 'src/out.ts'",
	},
	{
		title: 'a main checkout whose path holds a space -> quoted as a shell takes it',
		lotOf: spacedLot,
		paths: ['src/out.ts'],
		outside: 'src/out.ts',
		adds: "--add 'src/out.ts'",
	},
]

describe('scopeGuardOf - the add it asks for', { timeout: STORE_CASE_TIMEOUT }, () => {
	it.each(ROWS)('$title', ({ lotOf, paths, outside, adds }) => {
		const { lotFolder, name, main } = lotOf()
		const count = String(paths.length)

		const guard = scopeGuardOf({ lotFolder, paths })

		expect(guard).toEqual({
			reason: `${count} path(s) outside lot ${name}'s scope: ${outside}`,
			next: `cd ${shellWord(main)} && npx --no-install dialecte lot scope ${name} ${adds} --by <who> --reason "<why>"`,
		})
	})
})
