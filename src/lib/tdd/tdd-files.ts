/**
 * The files `dialecte tdd` reasons about: the hashes a receipt records (a test file by its tokens, so a
 * formatter pass changes nothing; the production files, everything not test code and not generated, by
 * their bytes), the test code of the change since its base (test files, helpers, fixtures, snapshots;
 * a file moved with its bytes is no change) and the ledger in the worktree's git folder.
 */
import { createHash } from 'node:crypto'
import { existsSync, lstatSync, readFileSync } from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'

import { onDiskPathOf } from '../file-system.ts'
import { computeWorkingState } from '../gate-records/state-hash.ts'
import { gitFolderOf, listRepositoryFiles, readGit, readHeadOrNone, tryReadGit } from '../git.ts'
import { gitBlobIds, readCommittedBytes } from '../handover/committed-bytes.ts'
import { runningJudge } from '../judge/running-judge.ts'
import { fillMessage } from '../knowledge/standard/fill-message.ts'
import { readPackagePrefix } from '../package-path.ts'
import { AGENT_SKILL_FOLDERS } from '../skills/sync-skills.constants.ts'
import { readSyncManifest } from '../skills/sync-skills.ts'
import {
	CLAUDE_AGENTS_FOLDER,
	STATION_AGENT_FILE_PATTERN,
} from '../stations/station-agents.constants.ts'
import { lockFolderOf } from '../store/lock-folder.ts'
import { updateRecord } from '../store/update-record.ts'
import { LOT_FILE_PATTERN } from '../worktree/worktree.constants.ts'
import { caseLabel } from './case-id.ts'
import { matchesGlob } from './match-glob.ts'
import { LS_TREE_ARGS } from './production-hash.constants.ts'
import { hashProductionTree } from './production-hash.ts'
import { isPytestTestFile } from './pytest-test-file.ts'
import { isRetiredReceipt, withoutRetired } from './retired-reds.ts'
import { listSuiteInfrastructure } from './suite-infrastructure.ts'
import { resolveTddBase } from './tdd-base.ts'
import {
	CONFTEST_FILE_PATTERN,
	FIXTURE_FOLDER_PATTERN,
	FOLDER_ENTRY_REFUSAL,
	INCLUDE_FILE_PATTERN,
	LEDGER_LOCK_REFUSAL,
	LEDGER_VERSION,
	PROVEN_ELSEWHERE_ROUTE,
	RESTING_KINDS,
	UNNAMED_RECEIPTS_LINE,
	SCRIPT_FILE_PATTERN,
	SNAPSHOT_FILE_PATTERN,
	SOURCE_FILE_PATTERN,
	TDD_LEDGER_FILE,
	TEST_CODE_KIND,
	TEST_FILE_KIND,
	TEST_FILE_PATTERN,
	TEST_FOLDER_PATTERN,
} from './tdd.constants.ts'
import { listRenames, presentTextOf } from './test-code-presence.ts'
import { testCodeTokens } from './test-code-tokens.ts'

import type { WorkingState } from '../gate-records/gate-records.types.ts'
import type { PackageJson } from '../package-json.types.ts'
import type { PackageDeclaration } from './package-declaration.types.ts'
import type { RetiredRed } from './retired-reds.types.ts'
import type {
	ChangedTestFile,
	HashedEntry,
	LedgerUnreadable,
	ProductionState,
	SyncOutputs,
	TddEntry,
	TddLedger,
	TddReceipt,
	TestCaseId,
	UnstampedEntry,
} from './tdd.types.ts'
import type { ChangeQuery } from './test-code-presence.types.ts'

/**
 * sha256 of the bytes git commits for the entry `file` of `root`: a file's content, a link's target text (never
 * followed); a folder git lists as one entry (a nested repository) is refused, naming its path.
 */
export function hashEntry(params: { root: string; file: string }): HashedEntry {
	const file = params.file.replace(/\/+$/, '')
	const path = join(params.root, file)
	if (lstatSync(path).isDirectory())
		return { refusal: FOLDER_ENTRY_REFUSAL.replace('{path}', () => file) }
	return { hash: createHash('sha256').update(readCommittedBytes(path)).digest('hex') }
}

export function hashText(text: string): string {
	return createHash('sha256').update(text).digest('hex')
}

/** sha256 of the test-code file `file` as it is on disk (`hashTestCodeText`): what a receipt of it records. */
export function hashTestCode(params: { root: string; file: string }): string {
	return hashTestCodeText({
		file: params.file,
		text: readFileSync(join(params.root, params.file), 'utf8'),
	})
}

/** sha256 of a test-code file's text: of its tokens for a source file, of its bytes for any other. */
export function hashTestCodeText(params: { file: string; text: string }): string {
	const { text } = params
	return hashText(
		SOURCE_FILE_PATTERN.test(params.file) ? testCodeTokens({ text, file: params.file }) : text,
	)
}

/**
 * sha256 over the production files of the package as they are on disk: git's tree of the working state (HEAD with
 * the changed and untracked unignored files on top) listed once, each production path with its mode and the blob
 * git commits for it (`hashProductionTree`); the index is never read and no file is read here. A folder git lists as
 * one entry (an untracked nested repository, a tracked gitlink) is a refusal naming it. `working`: the working
 * state the caller already read (`computeWorkingState`), read here when left out. `syncOutputs`: the run's sync
 * outputs (`readSyncOutputs`), read once per run by the entry point and passed here, never read here.
 */
export function hashProduction(params: {
	root: string
	declaration: PackageDeclaration
	syncOutputs: SyncOutputs
	working?: WorkingState
}): string | { refusal: string } {
	const { root, declaration, syncOutputs } = params
	const working = params.working ?? computeWorkingState(root)
	function isProduction(file: string): boolean {
		return isProductionPath({ root, file, declaration, syncOutputs })
	}
	const nested = working.nested.find(isProduction)
	if (nested !== undefined)
		return { refusal: FOLDER_ENTRY_REFUSAL.replace('{path}', () => nested.replace(/\/+$/, '')) }
	return hashProductionTree({ root, tree: working.tree, isProduction })
}

/**
 * The outputs of a skills sync in the host folders of `root`, read once per run: what each skills folder's manifest
 * lists (`installed` skills; beside the agents folder, its `dialecte-*` station agents), and the paths HEAD holds
 * there (one `git ls-tree`). A manifest outside these folders is never read.
 */
export function readSyncOutputs(root: string): SyncOutputs {
	const folders = Object.values(AGENT_SKILL_FOLDERS)
	const owned: string[] = []
	for (const folder of folders) {
		const manifest = readSyncManifest(join(root, folder))
		owned.push(...manifest.installed.map((name) => `${folder}/${name}`))
		if (dirname(folder) !== dirname(CLAUDE_AGENTS_FOLDER)) continue
		owned.push(
			...(manifest.stationAgents ?? [])
				.filter((name) => STATION_AGENT_FILE_PATTERN.test(name))
				.map((name) => `${CLAUDE_AGENTS_FOLDER}/${name}`),
		)
	}
	if (owned.length === 0) return { owned, tracked: new Set() }
	// Outside a work tree (a fault, a bare repository, a git folder) it fails; only an unborn HEAD holds nothing.
	if (readGit({ root, args: ['rev-parse', '--is-inside-work-tree'] }).trim() !== 'true') {
		throw new Error(`${root} is not inside a git work tree`)
	}
	if (readHeadOrNone(root) === undefined) return { owned, tracked: new Set() }
	const tracked = readGit({
		root,
		args: [...LS_TREE_ARGS, '--name-only', 'HEAD', '--', ...new Set(owned)],
	})
	return { owned, tracked: new Set(tracked.split('\0').filter(Boolean)) }
}

/** A path a skills sync wrote and HEAD does not hold: an owned path itself, or a path under an owned folder. */
export function isSyncOutput(params: { file: string; syncOutputs: SyncOutputs }): boolean {
	const { file, syncOutputs } = params
	if (syncOutputs.tracked.has(file)) return false
	return syncOutputs.owned.some((path) => file === path || file.startsWith(`${path}/`))
}

/**
 * A test file of a language tdd runs: a JS/TS test or spec file; a Python file pytest collects from the package
 * (`isPytestTestFile`: its pytest folder's `python_files`, `testpaths` and `norecursedirs`).
 */
export function isTestFile(params: { root: string; file: string }): boolean {
	return TEST_FILE_PATTERN.test(params.file) || isPytestTestFile(params)
}

/**
 * Test code by its path alone: a JS/TS test file, a pytest `conftest.py`, a helper or fixture in a test or fixture
 * folder, a snapshot. A Python file is a test file by its pytest configuration only, which `isPackageTestCode`
 * reads; the rules' unit context asks about JS/TS files alone.
 */
export function isTestCode(file: string): boolean {
	return TEST_FILE_PATTERN.test(file) || isTestSupport(file)
}

/** A pytest `conftest.py`, a file in a test or fixture folder, a snapshot. */
function isTestSupport(file: string): boolean {
	return (
		CONFTEST_FILE_PATTERN.test(file) ||
		TEST_FOLDER_PATTERN.test(file) ||
		SNAPSHOT_FILE_PATTERN.test(file)
	)
}

/**
 * Test code of the package: a test file (`isTestFile`) or test support (`isTestCode`), except under a folder the
 * package declares production (`"dialecte": { "tdd": { "production": ["src/test"] } }`), where only the test
 * files, conftests, fixtures, snapshots and `*.script.ts` are; and except the suite infrastructure (the vitest
 * setup and global setup files and the helpers they import, `listSuiteInfrastructure`): production of the lot that
 * fixes it.
 */
export function isPackageTestCode(params: {
	root: string
	file: string
	declaration: PackageDeclaration
}): boolean {
	const { file } = params
	const leftOut = leftOutPatternOf(params) !== undefined
	if (
		!TEST_FILE_PATTERN.test(file) &&
		(isTestSupport(file) || leftOut) &&
		listSuiteInfrastructure({ root: params.root, isTestSupport }).has(file)
	)
		return false
	const declared = productionFolderOf(params)
	if (declared !== undefined)
		return (
			isTestFile(params) ||
			CONFTEST_FILE_PATTERN.test(file) ||
			FIXTURE_FOLDER_PATTERN.test(file.slice(declared.length)) ||
			SNAPSHOT_FILE_PATTERN.test(file) ||
			SCRIPT_FILE_PATTERN.test(file)
		)
	return isTestFile(params) || isTestSupport(file) || leftOut
}

/**
 * The pattern by which `tsconfig.build.json` leaves the file out by name: `include` matches the file and a name
 * pattern of `exclude` does too, both as full paths; undefined when none does.
 */
function leftOutPatternOf(params: {
	file: string
	declaration: PackageDeclaration
}): string | undefined {
	const { leftOut } = params.declaration
	if (leftOut === undefined) return undefined
	const { folder, include, exclude } = leftOut
	const folders = folder.split('/')
	/** Whether the pattern, climbing from the package's folder or not, matches the file. */
	function matches(pattern: string): boolean {
		const segments = pattern.split('/').filter((segment) => segment !== '' && segment !== '.')
		let climbed = 0
		while (segments[climbed] === '..') climbed++
		const glob = segments.slice(climbed).join('/')
		// the folders climbed out of are taken literally: they are part of the path, never of the pattern
		const above = climbed === 0 ? [] : folders.slice(-climbed)
		const path = [...above, params.file].join('/')
		const last = segments.at(-1) ?? ''
		// a pattern naming a folder stands for everything under it
		const namesFolder = !INCLUDE_FILE_PATTERN.test(last)
		return (
			matchesGlob({ path, glob }) ||
			(namesFolder && matchesGlob({ path, glob: glob === '' ? '**/*' : `${glob}/**/*` }))
		)
	}
	return include.some(matches) ? exclude.find(matches) : undefined
}

/**
 * The pattern that alone makes the test code `file` test code: none for a test file, a file in a test or fixture
 * folder, a snapshot or a file of a declared production folder.
 */
export function leftOutOnlyPatternOf(params: {
	root: string
	file: string
	declaration: PackageDeclaration
}): string | undefined {
	if (isTestFile(params) || isTestSupport(params.file)) return undefined
	if (productionFolderOf(params) !== undefined) return undefined
	return leftOutPatternOf(params)
}

/** The folder the package declares production (`dialecte.tdd.production`) that holds the file; undefined when none. */
export function productionFolderOf(params: {
	file: string
	declaration: PackageDeclaration
}): string | undefined {
	// `./src/test`, `src/test/` and `src/test` name the same folder
	return params.declaration.productionFolders
		.map((folder) => folder.replace(/^(\.\/)+/, '').replace(/\/+$/, ''))
		.find((folder) => folder !== '' && params.file.startsWith(`${folder}/`))
}

/**
 * A file of the package that is production: not test code, not a declared generated doc, not the lot declaration, and
 * not a sync output of `syncOutputs` (`readSyncOutputs`, read once per run by its entry point and passed to every
 * judge). A generated source file is production.
 */
export function isProductionPath(params: {
	root: string
	file: string
	declaration: PackageDeclaration
	syncOutputs: SyncOutputs
}): boolean {
	const { file, syncOutputs } = params
	return (
		!isSyncOutput({ file, syncOutputs }) &&
		!isPackageTestCode(params) &&
		!params.declaration.generatedDocs.includes(file) &&
		!LOT_FILE_PATTERN.test(file) &&
		!file.startsWith('node_modules/')
	)
}

/**
 * The ledger as the package at `root` reads it, or why it cannot be read (never a stack trace). The repository top
 * reads every entry; a package below it, every entry but those of another package that is still there.
 */
export function readLedger(root: string): TddLedger | { failure: string } {
	const ledger = readWorktreeLedger(root)
	if ('failure' in ledger) return ledger
	const others = entriesOfOthers({ root, ledger })
	return others.size === 0
		? ledger
		: { ...ledger, entries: ledger.entries.filter((entry) => !others.has(entry)) }
}

/** The entries of the other packages that are still there: none at the repository top, which reads them all. */
function entriesOfOthers(params: { root: string; ledger: TddLedger }): Set<TddEntry> {
	const { root, ledger } = params
	const named = ledger.entries.filter((entry) => entry.package !== undefined)
	const own = named.length === 0 ? '' : readPackagePrefix({ root })
	if (own === '') return new Set()
	const top = readGit({ root, args: ['rev-parse', '--show-toplevel'] }).trim()
	return new Set(
		named.filter(
			({ package: from = own }) =>
				from !== own && isAnotherPackage({ folder: join(top, from), root }),
		),
	)
}

/** The folder holds a package that is not the one at `root`: two spellings of one folder name one package. */
function isAnotherPackage(params: { folder: string; root: string }): boolean {
	const { folder, root } = params
	return existsSync(join(folder, 'package.json')) && onDiskPathOf(folder) !== onDiskPathOf(root)
}

/**
 * The route of the refused `cases` whose only receipts are another package's (same title, same test call); none without
 * one. `retired`: this package's, cut from its own receipts alone (a label repeats between packages).
 */
export function provenElsewhereLines(params: {
	root: string
	cases: readonly (TestCaseId & { caseHash?: string })[]
	retired: readonly RetiredRed[]
}): string[] {
	const { root, cases, retired } = params
	const ledger = cases.length === 0 ? undefined : readWorktreeLedger(root)
	if (ledger === undefined || 'failure' in ledger) return []
	const others = entriesOfOthers({ root, ledger })
	const proofs = ledger.entries.filter(isProof)
	const elsewhere = cases.filter(
		({ file, name, caseHash }) =>
			proofs.some(
				(proof) => others.has(proof) && proof.name === name && proof.caseHash === caseHash,
			) &&
			!proofs.some(
				(proof) =>
					!others.has(proof) &&
					proof.name === name &&
					proof.file === file &&
					!isRetiredReceipt({ retired, receipt: proof }),
			),
	)
	if (elsewhere.length === 0) return []
	const labels = elsewhere.map(caseLabel).join(', ')
	return [fillMessage({ template: PROVEN_ELSEWHERE_ROUTE, values: { cases: labels } })]
}

/**
 * The line for the receipts of `ledger` that name no package (an older build wrote them): how many, their cases, how
 * to prove one anew. A case red anew under this build is out; none in a repository of one package.
 */
export function unnamedReceiptsLines(params: {
	root: string
	ledger: TddLedger
	retired: readonly RetiredRed[]
}): string[] {
	const proofs = withoutRetired(params).entries.filter(isProof)
	const anew = new Set(
		proofs
			.filter((proof) => proof.package !== undefined && !RESTING_KINDS.includes(proof.kind))
			.map(caseLabel),
	)
	const unnamed = proofs.filter(
		(proof) => proof.package === undefined && !anew.has(caseLabel(proof)),
	)
	if (unnamed.length === 0 || !holdsSeveralPackages(params)) return []
	const values = {
		count: String(unnamed.length),
		cases: [...new Set(unnamed.map(caseLabel))].join(', '),
	}
	return [fillMessage({ template: UNNAMED_RECEIPTS_LINE, values })]
}

/** A receipt that says something of its case: neither a freeze nor a refusal. */
function isProof(entry: TddEntry): entry is TddReceipt {
	return entry.kind !== 'freeze' && entry.kind !== 'refused'
}

/** The repository holds another package than the one at `root`: a folder with a `package.json` and a test file under it. */
function holdsSeveralPackages(params: { root: string }): boolean {
	const top = readGit({ root: params.root, args: ['rev-parse', '--show-toplevel'] }).trim()
	const files = listRepositoryFiles({ root: top, folder: '.' })
	const folders = files
		.filter((file) => basename(file) === 'package.json')
		.map(dirname)
		// the nearest package first
		.sort((one, other) => other.length - one.length)
	const own = readPackagePrefix(params) || '.'
	return files.some(function isOthersTest(file) {
		const folder = folders.find((each) => each === '.' || file.startsWith(`${each}/`))
		return (
			folder !== undefined &&
			folder !== own &&
			isTestFile({ root: join(top, folder), file: relative(folder, file) })
		)
	})
}

/** The ledger file of the worktree, every package's entries. */
function readWorktreeLedger(root: string): TddLedger | { failure: string } {
	const path = ledgerPath(root)
	if (!existsSync(path)) return { version: LEDGER_VERSION, entries: [] }
	const ledger = ledgerOfText(readFileSync(path, 'utf8'))
	if (!('unreadable' in ledger)) return ledger
	return { failure: unreadableLedgerLine({ path, unreadable: ledger.unreadable }) }
}

/** The line that says why the ledger file at `path` cannot be read. */
function unreadableLedgerLine(params: { path: string; unreadable: LedgerUnreadable }): string {
	if (params.unreadable === 'json')
		return `the receipts in ${params.path} cannot be read (not JSON); move it aside to start again`
	return `the receipts in ${params.path} are not of this cli (version ${LEDGER_VERSION} expected); move it aside to start again`
}

/**
 * The ledger a ledger file's text holds, or why it holds none: not JSON, or not of this cli's version. Pure: the
 * reader of a ledger copied as bytes (`lot start --from`) judges the bytes it hashed.
 *
 * @intent tell whether a text is a tdd ledger of this cli
 * @internal
 */
export function ledgerOfText(text: string): TddLedger | { unreadable: LedgerUnreadable } {
	let ledger: TddLedger
	try {
		ledger = JSON.parse(text) as TddLedger
	} catch {
		return { unreadable: 'json' }
	}
	if (ledger?.version !== LEDGER_VERSION || !Array.isArray(ledger.entries))
		return { unreadable: 'version' }
	return ledger
}

/**
 * Adds the entries to the ledger, with the production state they were taken at (`production`: kept under
 * its base beside the states already recorded); nothing written when there is no entry. The ledger is read again
 * under the lot's record lock and written whole: an unreadable one, or a lock not taken in time, is refused with
 * its line and nothing is written.
 */
export function appendEntries(params: {
	root: string
	entries: readonly UnstampedEntry[]
	production?: ProductionState
}): { refused: string } | undefined {
	if (params.entries.length === 0) return undefined
	const path = ledgerPath(params.root)
	// read before the lock is taken: a first read asks git
	const judge = runningJudge()
	const own = readPackagePrefix({ root: params.root })
	const entries = params.entries.map((entry) => ({ ...entry, package: own, judge }))
	const outcome = updateRecord({
		path,
		lockFolder: lockFolderOf({ worktree: params.root, record: path }),
		update: function appendToLedger(text) {
			const known = text === undefined ? emptyLedger() : ledgerOfText(text)
			if ('unreadable' in known)
				return { refuse: unreadableLedgerLine({ path, unreadable: known.unreadable }) }
			return { text: ledgerTextOf({ known, entries, production: params.production }) }
		},
	})
	if (!('refused' in outcome)) return undefined
	return {
		refused:
			outcome.by === 'lock'
				? fillMessage({ template: LEDGER_LOCK_REFUSAL, values: { refusal: outcome.refused } })
				: outcome.refused,
	}
}

function emptyLedger(): TddLedger {
	return { version: LEDGER_VERSION, entries: [] }
}

/** The text of `known` with `entries` added and `production` kept under its base. */
function ledgerTextOf(params: {
	known: TddLedger
	entries: readonly TddEntry[]
	production?: ProductionState
}): string {
	const { known, production } = params
	const states = {
		...known.production,
		...(production && {
			[production.base]: {
				...known.production?.[production.base],
				[production.hash]: production.files,
			},
		}),
	}
	const next: TddLedger = {
		version: LEDGER_VERSION,
		entries: [...known.entries, ...params.entries],
		...(Object.keys(states).length && { production: states }),
	}
	return `${JSON.stringify(next, null, '\t')}\n`
}

/**
 * Where the ledger of the worktree `root` is: its git folder's `dialecte-tdd.json`.
 *
 * @intent find the tdd ledger file of a worktree
 * @internal
 */
export function ledgerPath(root: string): string {
	return join(gitFolderOf(root), TDD_LEDGER_FILE)
}

/**
 * The commit the change is measured from, without where it came from: `resolveTddBase`'s commit (the lot base, or
 * `--base`), or why there is none.
 */
export function resolveBase(params: {
	root: string
	packageJson: PackageJson
	ref?: string
}): string | { failure: string } {
	const base = resolveTddBase(params)
	return 'failure' in base ? base : base.commit
}

/** Files changed since the base that still exist (new ones included), relative to the root, sorted. */
export function listChangedSince(params: ChangeQuery): string[] {
	return [...params.presence.paths]
		.filter(([, path]) => path.state !== 'deleted')
		.map(([file]) => file)
}

/**
 * Every test-code file changed since the base (test files, helpers, fixtures, snapshots) with its hash
 * (a source file's by its tokens).
 */
export function hashChangedTestCode(
	params: ChangeQuery & { declaration: PackageDeclaration },
): Map<string, string> {
	const { root, declaration, presence } = params
	const moved = listMovedFiles({
		...params,
		kindOf: function testCodeKind(file) {
			if (!isPackageTestCode({ root, file, declaration })) return undefined
			return isTestFile({ root, file }) ? TEST_FILE_KIND : TEST_CODE_KIND
		},
	})
	return new Map(
		listChangedSince(params)
			.filter((file) => !moved.has(file) && isPackageTestCode({ root, file, declaration }))
			.map((file) => [
				file,
				hashTestCodeText({ file, text: presentTextOf({ root, presence, file }) ?? '' }),
			]),
	)
}

/** A test file's kind for a move, in the package at `root`: a test file moves only to a test file. */
function testFileKindIn(root: string): (file: string) => string | undefined {
	return function testFileKind(file) {
		return isTestFile({ root, file }) ? TEST_FILE_KIND : undefined
	}
}

/**
 * The test files changed since the base (new ones included, deleted ones left out), with both texts; a test
 * file moved with its bytes as at the base is no change (`listMovedTestFiles`). A test file git reports renamed from a
 * test file is read at the base at its old path (`baseFile`): its untouched cases are the base's.
 */
export function listChangedTestFiles(params: ChangeQuery): ChangedTestFile[] {
	const { root, base, presence } = params
	const moved = listMovedFiles({ ...params, kindOf: testFileKindIn(root) })
	const renamed = listRenamedTestFilePairs(params)
	return listChangedSince(params)
		.filter((file) => isTestFile({ root, file }) && !moved.has(file))
		.map(function changedTestFile(file) {
			const baseFile = renamed.get(file)
			return {
				file,
				text: presentTextOf({ root, presence, file }) ?? '',
				baseText: readAtBase({ root, base, file: baseFile ?? file }),
				...(baseFile !== undefined && { baseFile }),
			}
		})
}

/**
 * The test files git reports renamed from a test file, new path → old path (`listRenames` of the presence map): tdd
 * reads each at the base at its old path.
 *
 * @intent pair each renamed test file with its old path, as tdd reads it
 * @internal
 */
export function listRenamedTestFilePairs(params: {
	root: string
	presence: ChangeQuery['presence']
}): Map<string, string> {
	const { root } = params
	return new Map(
		[...listRenames(params.presence)].filter(
			([file, from]) => isTestFile({ root, file }) && isTestFile({ root, file: from }),
		),
	)
}

/**
 * The changed test files (`listChangedTestFiles`) and the test files moved with their bytes (`listMovedTestFiles`),
 * in path order: every test file whose cases tdd lists.
 *
 * @intent list every test file of the change whose cases tdd reads, moved ones included
 * @internal
 */
export function listTestFilesOfChange(params: {
	changed: readonly ChangedTestFile[]
	moved: readonly ChangedTestFile[]
}): ChangedTestFile[] {
	return [...params.changed, ...params.moved].sort((one, other) =>
		one.file < other.file ? -1 : one.file > other.file ? 1 : 0,
	)
}

/** The test files moved since the base with their bytes (R100): their text is the base text of the old path. */
export function listMovedTestFiles(params: ChangeQuery): ChangedTestFile[] {
	const { presence } = params
	return [...listMovedTestFilePairs(params).keys()].sort().map(function movedTestFile(file) {
		const text = presentTextOf({ root: params.root, presence, file }) ?? ''
		return { file, text, baseText: text }
	})
}

/**
 * The test files moved since the base with their bytes (R100), new path → old path (`listMovedFiles` over test files).
 *
 * @intent pair each test file moved with its bytes with its old path
 * @internal
 */
export function listMovedTestFilePairs(params: ChangeQuery): Map<string, string> {
	return listMovedFiles({ ...params, kindOf: testFileKindIn(params.root) })
}

/**
 * The test files of the base that the change deletes (a test file moved with its bytes, or renamed to a test file git
 * pairs, is not deleted: it lives on at its new path), each judged by the package's pytest configuration as it is now.
 */
export function listDeletedTestFiles(params: ChangeQuery): string[] {
	const { root } = params
	const sources = new Set([
		...listMovedTestFilePairs(params).values(),
		...listRenamedTestFilePairs(params).values(),
	])
	return listDeletedSince(params).filter((file) => isTestFile({ root, file }) && !sources.has(file))
}

/**
 * The files moved since the base with their bytes (git's R100), new path → old path: each new file (added or
 * untracked) holding the very bytes a file the change deletes held at the base, each deleted file paired once,
 * and only within one kind (`kindOf`: undefined leaves a file out), so a rename that turns a test file on or
 * off is no move. An empty file holds nothing to move: never paired.
 */
export function listMovedFiles(
	params: ChangeQuery & { kindOf: (file: string) => string | undefined },
): Map<string, string> {
	const { root, base, kindOf, presence } = params
	const deleted = listDeletedSince(params).filter((file) => kindOf(file) !== undefined)
	if (deleted.length === 0) return new Map()
	// a new file, or a rename's new side (git pairs it; a move is judged by its bytes here)
	const added = [...presence.paths]
		.filter(
			([file, path]) =>
				(path.state === 'added' || path.state === 'renamed') &&
				(path.text ?? '') !== '' &&
				kindOf(file) !== undefined,
		)
		.map(([file]) => file)
	if (added.length === 0) return new Map()
	const baseBlobs = readGit({
		root,
		args: ['rev-parse', ...deleted.map((file) => `${base}:./${file}`)],
	}).split('\n')
	const addedBlobs = gitBlobIds({ root, files: added })
	const sourcesByKey = new Map<string, string[]>()
	deleted.forEach(function index(file, position) {
		const key = `${kindOf(file)}:${baseBlobs[position]}`
		sourcesByKey.set(key, [...(sourcesByKey.get(key) ?? []), file])
	})
	const moves = new Map<string, string>()
	added.forEach(function pair(file, position) {
		const source = sourcesByKey.get(`${kindOf(file)}:${addedBlobs[position]}`)?.shift()
		if (source !== undefined) moves.set(file, source)
	})
	return moves
}

/** The files of the base the change deletes (a rename's old side included), relative to the root, sorted. */
export function listDeletedSince(params: ChangeQuery): string[] {
	return [...params.presence.paths]
		.flatMap(([file, path]) => {
			if (path.state === 'renamed') return [path.from]
			return path.state === 'deleted' && path.atBase ? [file] : []
		})
		.sort()
}

/** The file as the base holds it; undefined when the base has no such file. */
export function readAtBase(params: {
	root: string
	base: string
	file: string
}): string | undefined {
	return tryReadGit({ root: params.root, args: ['show', `${params.base}:./${params.file}`] })
}

/**
 * How many production and test-code files the change touches since the base (deleted ones included); `syncOutputs`
 * the run's sync outputs, never production.
 */
export function countChangedFiles(params: {
	root: string
	base: string
	declaration: () => PackageDeclaration
	syncOutputs: SyncOutputs
}): { production: number; test: number } {
	const changed = readGit({
		root: params.root,
		args: ['diff', '--name-only', '--relative', '--no-renames', params.base],
	})
	const untracked = readGit({
		root: params.root,
		args: ['ls-files', '--others', '--exclude-standard'],
	})
	const files = [...new Set(`${changed}\n${untracked}`.split('\n').filter(Boolean))].filter(
		(file) => !LOT_FILE_PATTERN.test(file),
	)
	const { root, declaration, syncOutputs } = params
	const test = files.filter((file) =>
		isPackageTestCode({ root, file, declaration: declaration() }),
	).length
	const production = files.filter((file) =>
		isProductionPath({ root, file, declaration: declaration(), syncOutputs }),
	).length
	return { production, test }
}
