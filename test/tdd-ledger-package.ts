/**
 * The scratch repository of the ledger-package tests: a top pytest package with `packages/a` and `packages/b`, the
 * `tdd` runs and the gate's tdd step read in them, and the ledger they share.
 */
import { spawnSync } from 'node:child_process'
import {
	chmodSync,
	cpSync,
	mkdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import { runTdd } from '../src/commands/tdd.ts'
import { readPackageJson } from '../src/lib/package-json.ts'
import { checkTddReceipts } from '../src/lib/tdd/check-tdd-receipts.ts'
import { appendEntries, ledgerPath } from '../src/lib/tdd/tdd-files.ts'
import { createFrozenEditLot, refreezeEntry } from './frozen-edit-lot.ts'
import { REPOSITORY_CLI_PATH } from './gate-hook.constants.ts'
import { leftChangeRefusalsOf } from './left-change-lot.ts'
import {
	HUSKY_HOOK_RUNNER,
	HUSKY_PRE_COMMIT_WRAPPER,
	HUSKY_WRAPPER_FOLDER,
} from './scoped-hook-package.constants.ts'
import { git, writeFiles } from './scratch-repository.ts'
import { recordAnchorEndOf } from './station-tree-lot.ts'
import {
	CASE_ONE,
	NONE_TEXT,
	PROVE_ANEW,
	TWICE_STUB_TEXT,
	TWO_CASES_TEXT,
} from './tdd-ledger-package.constants.ts'
import {
	ADD_ONE_PYTEST_TEXT,
	ADD_PYTEST_FILE,
	ADDER_FILE,
	ADDER_IMPLEMENTED_TEXT,
	ADDER_SUBTRACTING_TEXT,
	PACKAGE_TOML_TEXT,
} from './tdd-runners-python-workspace.constants.ts'
import { createPythonPackage } from './tdd-runners-python-workspace.ts'

import { expect } from 'vitest'

import type { TddEntry } from '../src/lib/tdd/tdd.types.ts'

export function manifest(extra: object = {}): string {
	return `${JSON.stringify({ name: 'demo', ...extra })}\n`
}

/** A repository of the top package, `packages/a` and `packages/b`, each a pytest package whose code subtracts. */
export function repository(committed: Record<string, string> = {}): string {
	const packages = ['packages/a', 'packages/b'].flatMap((folder) => [
		[`${folder}/package.json`, manifest()],
		[`${folder}/pyproject.toml`, PACKAGE_TOML_TEXT],
		[`${folder}/${ADDER_FILE}`, ADDER_SUBTRACTING_TEXT],
	])
	return createPythonPackage({
		committed: {
			[ADDER_FILE]: ADDER_SUBTRACTING_TEXT,
			...Object.fromEntries(packages),
			...committed,
		},
	})
}

/** The line a refusal prints for `cases` whose receipts another package holds. */
export function elsewhereLine(cases: string): string {
	return `receipts of another package do not count here: ${cases} - prove it in this one (in a lot, end a running test-writer station first): ${PROVE_ANEW}`
}

/** Writes one file of the package at `root`. */
export function write(params: { folder: string; file: string; text: string }): void {
	writeFiles({ root: params.folder, files: { [params.file]: params.text } })
}

/** A `tdd` run: its summary, its case lines as `<status> <label>`, its route and unnamed-receipt lines. */
export async function tdd(params: { cwd: string; verb: 'red' | 'green' | 'status' }) {
	const { cwd, verb } = params
	const { output } = await runTdd({ cwd, argv: [verb], now: () => new Date() })
	const lines = output.split('\n')
	return {
		summary: lines.find((line) => line.startsWith(`tdd ${verb}: `))?.split(';')[0],
		cases: lines
			.filter((line) => /^(red|green|unchanged|kept|refused|missing receipt) /.test(line))
			.map((line) => line.split(/ {2,}/).slice(0, 2).join(' ')),
		route: lines.filter((line) => line.startsWith('receipts of another package')),
		unnamed: lines.filter((line) => line.includes('name no package')),
		rollback: lines.filter((line) => /rollback|not counted|went back/.test(line)),
	}
}

/** The gate's tdd step of the package at `root`. */
export async function stepOf(root: string) {
	const check = await checkTddReceipts({
		root,
		packageJson: readPackageJson(root),
		measureLot: true,
	})
	const lines = [...(check.lines ?? []), ...(check.details ?? [])]
	return {
		status: check.status,
		note: 'note' in check ? check.note : undefined,
		missing: lines.filter((line) => line.startsWith('missing receipt')),
		route: lines.filter((line) => line.startsWith('receipts of another package')),
		unnamed: lines.filter((line) => line.includes('name no package')),
		refused: leftChangeRefusalsOf(lines),
	}
}

/** `test_one` (or the case of `text`) red on the subtracting code, then green on the implemented one, each content ending with `suffix`. */
export async function prove(params: {
	folder: string
	file?: string
	text?: string
	suffix?: string
}) {
	const { folder, file = ADD_PYTEST_FILE, text = ADD_ONE_PYTEST_TEXT, suffix = '' } = params
	// a content of its own: no run of another package recorded it
	if (suffix) write({ folder, file: ADDER_FILE, text: `${ADDER_SUBTRACTING_TEXT}${suffix}` })
	write({ folder, file, text })
	const red = await tdd({ cwd: folder, verb: 'red' })
	write({ folder, file: ADDER_FILE, text: `${ADDER_IMPLEMENTED_TEXT}${suffix}` })
	const green = await tdd({ cwd: folder, verb: 'green' })
	expect([red.summary?.slice(0, 14), green.summary?.slice(0, 16)]).toEqual([
		'tdd red: 1 red',
		'tdd green: 1 gre',
	])
}

/** Every entry of the ledger file, whichever package wrote it. */
export function entriesOf(root: string): (TddEntry & { package?: string })[] {
	return (
		JSON.parse(readFileSync(ledgerPath(root), 'utf8')) as {
			entries: (TddEntry & { package?: string })[]
		}
	).entries
}

/** The kind of every entry, in the order written. */
export function kindsOf(root: string): string[] {
	return entriesOf(root).map((entry) => entry.kind)
}

/** The ledger as an older build wrote it: no entry names a package. */
export function stripPackages(root: string): void {
	const entries = entriesOf(root).map((entry) => ({ ...entry, package: undefined }))
	writeFileSync(ledgerPath(root), JSON.stringify({ version: 3, entries }))
}

/** `packages/a` proven red then green, then copied whole as `packages/c`. */
export async function copiedRepository() {
	const root = repository()
	const packageA = join(root, 'packages/a')
	const packageC = join(root, 'packages/c')
	await prove({ folder: packageA })
	cpSync(packageA, packageC, { recursive: true })
	return { root, packageA, packageC }
}

/** The printed steps: the code broken as `broken`, red; back with one more line, green; the line out, green. */
export async function walk(params: {
	folder: string
	broken: string
	aside?: string
	/** The code the folder holds, which the walk puts back. */
	code?: string
}) {
	const { folder, broken, aside, code = ADDER_IMPLEMENTED_TEXT } = params
	const away = join(folder, '../../aside.txt')
	write({ folder, file: ADDER_FILE, text: broken })
	if (aside) renameSync(join(folder, aside), away)
	const red = await tdd({ cwd: folder, verb: 'red' })
	if (aside) renameSync(away, join(folder, aside))
	write({ folder, file: ADDER_FILE, text: `${code}\n` })
	const green = await tdd({ cwd: folder, verb: 'green' })
	write({ folder, file: ADDER_FILE, text: code })
	const again = await tdd({ cwd: folder, verb: 'green' })
	return { red, green, again, rollback: [red, green, again].flatMap((run) => run.rollback) }
}

/** A hand-written red of `add > one` in a file that is absent, and its freeze. */
export function handRed(root: string): void {
	const hash = 'a'.repeat(64)
	const at = '2026-12-27T10:00:00.000Z'
	const file = 'src/add.test.ts'
	const hashes = { testFileHash: hash, caseHash: hash, productionHash: hash, at }
	appendEntries({
		root,
		entries: [
			{ kind: 'red', file, name: 'add > one', project: '', ...hashes },
			{ kind: 'freeze', files: { [file]: hash }, at },
		],
	})
}

/** The copy in `packages/c`, a second case written in its test file before any run there. */
export async function copiedThenGrown() {
	const { packageC } = await copiedRepository()
	write({ folder: packageC, file: 'twice.py', text: TWICE_STUB_TEXT })
	write({ folder: packageC, file: ADD_PYTEST_FILE, text: TWO_CASES_TEXT })
	return packageC
}

/** `packages/a`'s proven test moved to another path of `packages/b`, whose code is right already. */
export async function movedToAnotherPath() {
	const root = repository()
	const packageA = join(root, 'packages/a')
	const packageB = join(root, 'packages/b')
	await prove({ folder: packageA })
	write({ folder: packageB, file: ADDER_FILE, text: ADDER_IMPLEMENTED_TEXT })
	write({ folder: packageB, file: 'tests/test_sum.py', text: ADD_ONE_PYTEST_TEXT })
	rmSync(join(packageA, ADD_PYTEST_FILE))
	return packageB
}

/** A test of `packages/a` whose only receipt is `unchanged`, then moved to `packages/b`. */
export async function movedUnchanged() {
	const root = repository({
		[`packages/a/${ADDER_FILE}`]: ADDER_IMPLEMENTED_TEXT,
		[`packages/b/${ADDER_FILE}`]: ADDER_IMPLEMENTED_TEXT,
		[`packages/a/${ADD_PYTEST_FILE}`]: ADD_ONE_PYTEST_TEXT,
	})
	const packageA = join(root, 'packages/a')
	write({ folder: packageA, file: ADD_PYTEST_FILE, text: `# note\n${ADD_ONE_PYTEST_TEXT}` })
	const first = await tdd({ cwd: packageA, verb: 'red' })
	expect(first.cases).toEqual([`unchanged ${CASE_ONE}`])
	const packageB = join(root, 'packages/b')
	write({ folder: packageB, file: ADD_PYTEST_FILE, text: `# note\n${ADD_ONE_PYTEST_TEXT}` })
	rmSync(join(packageA, ADD_PYTEST_FILE))
	return packageB
}

/** Renames `packages/a` to `folder` and answers its new path. */
export function renamedTo(folder: string) {
	return function renamed(root: string): string {
		renameSync(join(root, 'packages/a'), join(root, folder))
		return join(root, folder)
	}
}

/** The frozen-edit lot, one entry appended from a `packages/a` of its worktree, then its test review ended. */
export function lotWithNestedEntry() {
	const lot = createFrozenEditLot()
	write({ folder: lot.worktree, file: 'packages/a/package.json', text: manifest() })
	appendEntries({
		root: join(lot.worktree, 'packages/a'),
		entries: [refreezeEntry({ lot, files: [] })],
	})
	recordAnchorEndOf({ lot, verdict: 'approve' })
	return lot
}

/** One package beside a fixture folder with a manifest and no test, and a test file of no manifest; a new test. */
export function onePackageWithRed(): string {
	return createPythonPackage({
		committed: {
			[ADDER_FILE]: ADDER_SUBTRACTING_TEXT,
			'evals/x/package.json': manifest(),
			'evals/x/data.py': 'X = 1\n',
			'evals/y/test_y.py': 'def test_y():\n    assert True\n',
		},
		written: { [ADD_PYTEST_FILE]: ADD_ONE_PYTEST_TEXT },
	})
}

/**
 * The proven test of `packages/a` moved to `packages/b`, which has a commit hook of its own: `git commit` runs
 * `gate --hook` there through husky's wrappers. With `away`, `b` holds no `adder.py` and imports the one of `a`.
 */
export async function movedUnderHook(params: { away: boolean }): Promise<string> {
	const step = { name: 'noop', run: 'true' }
	const root = repository({
		'.gitignore': `__pycache__\n.pytest_cache\n${HUSKY_WRAPPER_FOLDER}\n`,
		'.husky/pre-commit': `cd packages/b\nnode '${REPOSITORY_CLI_PATH}' gate --hook\n`,
		'packages/b/package.json': manifest({ dialecte: { gate: { full: [step], hook: [step] } } }),
	})
	const packageA = join(root, 'packages/a')
	const packageB = join(root, 'packages/b')
	if (params.away) {
		rmSync(join(packageB, ADDER_FILE))
		const toml = PACKAGE_TOML_TEXT.replace('["."]', '[".", "../a"]')
		write({ folder: packageB, file: 'pyproject.toml', text: toml })
		write({ folder: packageB, file: 'extra.py', text: 'X = 1\n' })
		git({ root, args: ['add', '-A'] })
		git({ root, args: ['commit', '-q', '-m', 'chore: b imports a'] })
	}
	mkdirSync(join(root, HUSKY_WRAPPER_FOLDER), { recursive: true })
	for (const [file, text] of [
		['h', HUSKY_HOOK_RUNNER],
		['pre-commit', HUSKY_PRE_COMMIT_WRAPPER],
	] as const) {
		writeFileSync(join(root, HUSKY_WRAPPER_FOLDER, file), text)
		chmodSync(join(root, HUSKY_WRAPPER_FOLDER, file), 0o755)
	}
	git({ root, args: ['config', 'core.hooksPath', HUSKY_WRAPPER_FOLDER] })
	await prove({ folder: packageA })
	if (!params.away) write({ folder: packageB, file: ADDER_FILE, text: ADDER_IMPLEMENTED_TEXT })
	write({ folder: packageB, file: ADD_PYTEST_FILE, text: ADD_ONE_PYTEST_TEXT })
	rmSync(join(packageA, ADD_PYTEST_FILE))
	return packageB
}

/** The printed steps in `packages/b`, to their end: the red's cases and the summary of each green. */
export async function walkPrinted(params: { folder: string; away: boolean }) {
	const { folder, away } = params
	if (!away) {
		const { red, green, again } = await walk({ folder, broken: NONE_TEXT })
		return { red: red.cases, greens: [green.summary, again.summary] }
	}
	const code = '../a/adder.py'
	write({ folder, file: code, text: NONE_TEXT })
	const red = await tdd({ cwd: folder, verb: 'red' })
	write({ folder, file: code, text: ADDER_IMPLEMENTED_TEXT })
	write({ folder, file: 'extra.py', text: 'X = 1\n\n' })
	const green = await tdd({ cwd: folder, verb: 'green' })
	return { red: red.cases, greens: [green.summary] }
}

/** Every file staged and committed, the hook run: the exit status and the hook's tdd lines. */
export function commitThroughHook(folder: string) {
	git({ root: folder, args: ['add', '-A', ':/'] })
	const commit = spawnSync('git', ['commit', '-q', '-m', 'test: moved'], {
		cwd: folder,
		encoding: 'utf8',
	})
	const lines = `${commit.stdout}${commit.stderr}`.split('\n')
	return { status: commit.status, tdd: lines.filter((line) => /^(ok|skip|FAIL) +tdd /.test(line)) }
}
