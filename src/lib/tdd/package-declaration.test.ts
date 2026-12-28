import { realpathSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import { writeStoreLot } from '../../../test/brief-workspace.ts'
import { refusalsOf } from '../../../test/damaged-lot-workspace.ts'
import { showArguments } from '../../../test/handover-usage.ts'
import { withJson } from '../../../test/lot-start-workspace.ts'
import { START_NOW } from '../../../test/lot-start.constants.ts'
/** Which declaration counts for a lot: the lot base's, else the worktree's, or why neither reads. */
import {
	API_PAGE,
	BASE_DECLARATION,
	BASE_DIALECTE,
	BASE_UNREAD_NOTE,
	LOT_DECLARATION,
	LOT_DIALECTE,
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
	unreadTextOf,
	unresolveBase,
} from '../../../test/package-declaration-lot.ts'
import { git, temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { createHandoverLot } from '../../../test/step-events-handover.ts'
import {
	LOT_TDD_SCENARIO_TIMEOUT,
	STORE_CASE_TIMEOUT,
} from '../../../test/test-timing.constants.ts'
import {
	createWiringWorkspace,
	wiringPlanOf,
	wiringRowOf,
	wiringSectionOf,
} from '../../../test/wiring-fixtures.ts'
import { runHandoverShow } from '../../commands/handover.ts'
import { runLot } from '../../commands/lot.ts'
import { probeGit } from '../git.ts'
import { checkBrief } from '../store/brief.ts'
import { wiringPathsOf } from '../wiring/wiring-reads.ts'
import { packageDeclarationAt, readPackageDeclaration } from './package-declaration.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { DeclarationLot } from '../../../test/package-declaration-lot.types.ts'

// every read passes through; one case fails one read
vi.mock('../git.ts', async function passThrough(importOriginal) {
	const actual = await importOriginal<typeof import('../git.ts')>()
	return { ...actual, probeGit: vi.fn(actual.probeGit) }
})

type Row = {
	row: string
	setUp: () => DeclarationLot
	read: unknown
}

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const CONFIG = 'tsconfig.build.json'
const BROKEN_CONFIG = '{ "include": ['
/** The open lot a stacked start stands on, and its branch. */
const PARENT_LOT = '0005-repo-parent'
const PARENT_BRANCH = 'feat/parent'

/** A build config leaving out the files `pattern` names. */
function configLeavingOut(pattern: string): string {
	return `{ "include": ["src"], "exclude": ["${pattern}"] }\n`
}

/** The refusal over a lot base that cannot be resolved, whole. */
const BASE_UNRESOLVED_TEXT =
	'dialecte.baseBranch names nowhere, but there is no such branch, local or on origin; dialecte tdd red --base <ref> names the commit the declaration is read at'

/** Removes the loose object of `path` as `main` holds it: git lists the file and cannot read it. */
function loseBaseBlob(params: { root: string; path: string }): void {
	const { root, path } = params
	const id = git({ root, args: ['rev-parse', `main:${path}`] }).trim()
	rmSync(join(root, '.git', 'objects', id.slice(0, 2), id.slice(2)), { force: true })
}

/**
 * A wiring workspace with an open parent lot whose branch edits `package.json`, so its head reads, while the base
 * `package.json` is lost; the base commit, short.
 */
function stackedOverLostManifest() {
	const { workspace, briefPath } = createWiringWorkspace({
		files: { 'package.json': manifestText(BASE_DIALECTE) },
	})
	const root = workspace.repository
	const commit = git({ root, args: ['rev-parse', '--short', 'main'] }).trim()
	git({ root, args: ['checkout', '-q', '-b', PARENT_BRANCH] })
	writeFiles({ root, files: { 'package.json': manifestText(LOT_DIALECTE) } })
	commitAll(root)
	git({ root, args: ['checkout', '-q', 'main'] })
	writeStoreLot({
		workspace,
		name: PARENT_LOT,
		scope: ['src/dataflow/parent.ts'],
		branch: PARENT_BRANCH,
		repository: realpathSync(root),
	})
	loseBaseBlob({ root, path: 'package.json' })
	return { workspace, briefPath, commit }
}

/** A package in a folder no git repository holds. */
function outsideGit(): DeclarationLot {
	const root = temporaryFolder('dialecte-no-git-')
	writeFiles({ root, files: { 'package.json': manifestText(LOT_DIALECTE) } })
	return { root }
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
			row: 'a folder outside any git repository → the worktree declaration',
			setUp: outsideGit,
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

type LostRow = {
	/** The file or folder of `main` whose git object is removed. */
	lost: string
	base: Record<string, string>
	/** What the lot commits over `base`: its own objects, so the worktree still reads. */
	lot: Record<string, string>
}

const PAGE = 'skills/demo/references/api.md'
const PARENT = 'tsconfig.parent.json'
/** A package the gate infers its steps for, with no `package.json`. */
const PYTHON_FILES = { 'pyproject.toml': '[project]\n', 'uv.lock': 'version = 1\n' }
const PYTHON_LOT_FILES = {
	'pyproject.toml': '[project]\nname = "demo"\n',
	'uv.lock': 'version = 2\n',
	'package.json': manifestText(LOT_DIALECTE),
}
const BASE_FILES = {
	'package.json': manifestText(BASE_DIALECTE),
	[CONFIG]: configLeavingOut('**/*.fixtures.ts'),
	[PAGE]: API_PAGE,
}
const LOT_FILES = {
	'package.json': manifestText(LOT_DIALECTE),
	[CONFIG]: configLeavingOut('**/*.doubles.ts'),
	[PAGE]: `${API_PAGE}More.\n`,
}

const LOST_ROWS: LostRow[] = [
	{ lost: CONFIG, base: BASE_FILES, lot: LOT_FILES },
	{ lost: 'package.json', base: BASE_FILES, lot: LOT_FILES },
	{
		lost: 'dialecte.json',
		base: { 'dialecte.json': '{}\n' },
		lot: { 'dialecte.json': '{ }\n', 'package.json': manifestText(LOT_DIALECTE) },
	},
	{ lost: 'skills', base: BASE_FILES, lot: LOT_FILES },
	{ lost: PAGE, base: BASE_FILES, lot: LOT_FILES },
	{
		lost: PARENT,
		base: {
			'package.json': manifestText(BASE_DIALECTE),
			[CONFIG]: `{ "extends": "./${PARENT}", "include": ["src"] }\n`,
			[PARENT]: '{ "exclude": ["**/*.fixtures.ts"] }\n',
		},
		lot: {
			'package.json': manifestText(LOT_DIALECTE),
			[PARENT]: '{ "exclude": ["**/*.doubles.ts"] }\n',
		},
	},
	{ lost: 'pyproject.toml', base: PYTHON_FILES, lot: PYTHON_LOT_FILES },
	{ lost: 'uv.lock', base: PYTHON_FILES, lot: PYTHON_LOT_FILES },
]

/** The refusal over git failing to read `what`, its reason matched whatever git says. */
function lostTextOf(what: string): RegExp {
	const literal = what.replaceAll('.', '\\.')
	return new RegExp(
		`^git cannot read ${literal} \\(git .+\\): repair the repository, then run the command again$`,
		's',
	)
}

describe('what the lot base holds that git cannot read', () => {
	it.each(LOST_ROWS)('$lost → unread, naming it, the commit and what to do', (row) => {
		const root = lotBranch({ files: row.base })
		writeFiles({ root, files: row.lot })
		commitAll(root)
		const commit = git({ root, args: ['rev-parse', '--short', 'main'] }).trim()
		loseBaseBlob({ root, path: row.lost })

		expect(readPackageDeclaration({ root })).toEqual({
			unread: { text: expect.stringMatching(lostTextOf(`${row.lost} at the lot base ${commit}`)) },
		})
	})

	it('the commit HEAD names → unread, never the worktree declaration', () => {
		const { root } = editedLot({ committed: true })
		const head = git({ root, args: ['rev-parse', 'HEAD'] }).trim()
		rmSync(join(root, '.git', 'objects', head.slice(0, 2), head.slice(2)), { force: true })

		expect(readPackageDeclaration({ root })).toEqual({
			unread: { text: expect.stringMatching(lostTextOf('the commit HEAD names')) },
		})
	})
})

describe('the texts of an unread declaration, whole', () => {
	it("git cannot tell the package's folder at the lot base → unread, naming the folder and the commit", async () => {
		const { probeGit: actual } = await vi.importActual<typeof import('../git.ts')>('../git.ts')
		const { root } = editedLot({ committed: true })
		const commit = git({ root, args: ['rev-parse', '--short', 'main'] }).trim()
		vi.mocked(probeGit).mockImplementation(function failingPrefix(params) {
			return params.args.includes('--show-prefix')
				? { failed: true, read: 'git rev-parse --show-prefix: fatal: broken' }
				: actual(params)
		})

		const read = readPackageDeclaration({ root })
		vi.mocked(probeGit).mockImplementation(actual)

		expect(read).toEqual({
			unread: {
				text: `git cannot read the package's folder at the lot base ${commit} (git rev-parse --show-prefix: fatal: broken): repair the repository, then run the command again`,
			},
		})
	})

	it('a lot base that cannot be resolved → the failure, then the verb that takes --base', () => {
		const { root } = unresolvedBaseLot({})

		expect(readPackageDeclaration({ root })).toEqual({
			unread: { text: BASE_UNRESOLVED_TEXT },
		})
	})

	it('a worktree build config that does not parse → the file, why, and the repair', () => {
		const root = lotBranch({ files: { 'package.json': manifestText(BASE_DIALECTE) } })
		writeFiles({ root, files: { [CONFIG]: BROKEN_CONFIG } })

		expect(readPackageDeclaration({ root })).toEqual({
			unread: { text: "tsconfig.build.json does not read (']' expected.): repair it" },
		})
	})

	it('a base build config that does not parse, repaired → the line names the commit, the file and why', () => {
		const root = lotBranch({
			files: { 'package.json': manifestText(BASE_DIALECTE), [CONFIG]: BROKEN_CONFIG },
		})
		writeFiles({ root, files: { [CONFIG]: configLeavingOut('**/*.fixtures.ts') } })
		commitAll(root)
		const commit = git({ root, args: ['rev-parse', '--short', 'main'] }).trim()

		expect(readPackageDeclaration({ root })).toMatchObject({
			note: `the declaration at the lot base ${commit} does not read (tsconfig.build.json: ']' expected.): this worktree's counts`,
		})
	})
})

describe('packageDeclarationAt', () => {
	it('a commit given, the worktree edited since → the declaration that commit holds', () => {
		const { root } = editedLot({ committed: true })

		expect(packageDeclarationAt({ root, commit: 'main' })).toEqual({
			declaration: BASE_DECLARATION,
		})
	})
})

describe('the readers of the declaration over an unread one', () => {
	it('wiringPathsOf, a worktree package.json that does not parse → refused with the text', () => {
		const { root } = brokenWorktreeLot()
		const text = unreadTextOf(root)

		expect(() => wiringPathsOf({ root, commit: 'main', scope: [], rows: [] })).toThrow(text)
	})

	it(
		'the hand-over card, the lot base not resolvable → its tdd section says the declaration is unread',
		{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
		() => {
			const lot = createHandoverLot()
			unresolveBase(lot.root)
			const text = unreadTextOf(lot.root)

			const shown = runHandoverShow({ ...showArguments({ lot }), columns: 600 })

			expect(shown.output).toContain(text)
		},
	)

	it(
		'the hand-over card, the lot base not resolvable → its whole line',
		{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
		() => {
			const lot = createHandoverLot()
			unresolveBase(lot.root)

			const shown = runHandoverShow({ ...showArguments({ lot }), columns: 600 })

			expect(shown.output).toContain(`declaration unread: ${BASE_UNRESOLVED_TEXT}`)
		},
	)

	it(
		'a lot start over a plan with a wiring table, the main checkout package.json not parsing → a wiring refusal on the plan',
		{ timeout: STORE_CASE_TIMEOUT },
		() => {
			const { workspace, briefPath } = createWiringWorkspace()
			writeFiles({ root: workspace.repository, files: { 'package.json': '{' } })
			const text = unreadTextOf(realpathSync(workspace.repository))

			const result = checkBrief({ briefPath, caseInsensitive: false })

			expect(result.refused.filter((refusal) => refusal.rule === 'wiring')).toEqual([
				{ rule: 'wiring', field: 'plan', detail: text },
			])
		},
	)

	it(
		'a lot start over a plan with a wiring table, the base build config git cannot read → a wiring refusal on the plan',
		{ timeout: STORE_CASE_TIMEOUT },
		() => {
			const { workspace, briefPath } = createWiringWorkspace({
				files: { 'package.json': manifestText(BASE_DIALECTE), [CONFIG]: '{}\n' },
			})
			const commit = git({
				root: workspace.repository,
				args: ['rev-parse', '--short', 'main'],
			}).trim()
			loseBaseBlob({ root: workspace.repository, path: CONFIG })

			const result = checkBrief({ briefPath, caseInsensitive: false })

			expect(result.refused.filter((refusal) => refusal.rule === 'wiring')).toEqual([
				{
					rule: 'wiring',
					field: 'plan',
					detail: expect.stringMatching(lostTextOf(`${CONFIG} at the lot base ${commit}`)),
				},
			])
		},
	)

	it(
		'a stacked start over a plan with a wiring table, the base package.json git cannot read → a wiring refusal on the plan',
		{ timeout: STORE_CASE_TIMEOUT },
		() => {
			const { briefPath, commit } = stackedOverLostManifest()

			const result = checkBrief({ briefPath, caseInsensitive: false, stackOn: PARENT_LOT })

			expect(result.refused.filter((refusal) => refusal.rule === 'wiring')).toEqual([
				{
					rule: 'wiring',
					field: 'plan',
					detail: expect.stringMatching(lostTextOf(`package.json at the lot base ${commit}`)),
				},
			])
		},
	)

	it.each([
		{ name: 'alone', otherLots: [], rules: ['wiring'] },
		{
			name: 'beside another refusal',
			otherLots: [{ name: '0006-repo-third', scope: ['src/dataflow/'] }],
			rules: ['wiring', 'overlap'],
		},
	])(
		'lot start --on over a base package.json git cannot read, $name → exit 2, the wiring refusal kept',
		{ timeout: STORE_CASE_TIMEOUT },
		(row) => {
			const { workspace, briefPath, commit } = stackedOverLostManifest()
			for (const other of row.otherLots) writeStoreLot({ workspace, ...other })

			const started = withJson(
				runLot({
					cwd: workspace.workspace,
					argv: ['start', briefPath, '--on', PARENT_LOT, '--dry-run', '--json'],
					now: START_NOW,
				}),
			)

			const refused = refusalsOf({ json: started.json })
			expect({
				exitCode: started.exitCode,
				rules: refused.map((refusal) => refusal.rule),
				wiring: refused.find((refusal) => refusal.rule === 'wiring')?.detail,
			}).toEqual({
				exitCode: 2,
				rules: row.rules,
				wiring: expect.stringMatching(lostTextOf(`package.json at the lot base ${commit}`)),
			})
		},
	)

	it(
		'a plain lot start over a base package.json git cannot read, with another refusal → exit 2, the wiring refusal beside it',
		{ timeout: STORE_CASE_TIMEOUT },
		() => {
			const { workspace, briefPath } = createWiringWorkspace({
				files: { 'package.json': manifestText(BASE_DIALECTE) },
			})
			writeStoreLot({ workspace, name: '0006-repo-third', scope: ['src/dataflow/'] })
			loseBaseBlob({ root: workspace.repository, path: 'package.json' })

			const started = withJson(
				runLot({
					cwd: workspace.workspace,
					argv: ['start', briefPath, '--dry-run', '--json'],
					now: START_NOW,
				}),
			)

			expect({
				exitCode: started.exitCode,
				rules: refusalsOf({ json: started.json }).map((refusal) => refusal.rule),
			}).toEqual({ exitCode: 2, rules: ['wiring', 'overlap'] })
		},
	)

	it.each([
		{
			lost: CONFIG,
			plan: wiringPlanOf(),
			detail: 'git cannot read tsconfig.build.json at the lot base',
		},
		{
			lost: 'package.json',
			plan: wiringPlanOf({ sections: wiringSectionOf({ rows: [wiringRowOf({ step: 'x' })] }) }),
			detail: 'the Step cell must be a step number',
		},
	])(
		'a plain lot start, base $lost git cannot read, the sole wiring refusal not that of the base package.json read → exit 2, its own refusal',
		{ timeout: STORE_CASE_TIMEOUT },
		(row) => {
			const { workspace, briefPath } = createWiringWorkspace({
				plan: row.plan,
				files: { 'package.json': manifestText(BASE_DIALECTE), [CONFIG]: '{}\n' },
			})
			loseBaseBlob({ root: workspace.repository, path: row.lost })

			const started = withJson(
				runLot({
					cwd: workspace.workspace,
					argv: ['start', briefPath, '--dry-run', '--json'],
					now: START_NOW,
				}),
			)

			expect({
				exitCode: started.exitCode,
				refused: refusalsOf({ json: started.json }),
			}).toEqual({
				exitCode: 2,
				refused: [
					{
						field: expect.any(String),
						rule: 'wiring',
						detail: expect.stringContaining(row.detail),
					},
				],
			})
		},
	)
})
