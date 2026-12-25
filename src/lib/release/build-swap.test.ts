/**
 * `npm run build` over a scratch package in a temporary folder, with a fake build that writes files as tsup does: it
 * empties the folder it writes into (the out dir its arguments name, else `dist`), then writes there.
 */
import { spawn, spawnSync } from 'node:child_process'
import {
	chmodSync,
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import {
	HOLD_SCRIPT,
	PID_LOCK_MODULE,
	RUN_LOCK_RELEASE_SCRIPT,
} from '../../../test/two-writers.constants.ts'
import { runTwoWriters, startHeldChild } from '../../../test/two-writers.ts'
import { OUT_DIR, SWAP_LOCK } from './build-swap.constants.ts'
import { buildAndSwap } from './build-swap.ts'

import { afterAll, describe, expect, it, onTestFinished } from 'vitest'

import type { RunBuild } from './build-swap.types.ts'

const PACKAGE_ROOT = resolve(import.meta.dirname, '..', '..', '..')
const CACHE = join('node_modules', '.cache')
const NAMED_FOLDER = 'elsewhere'
const BIN = 'cli.js'
/** How long a swap of these cases waits for the lock: far above the time another one holds it. */
const LOCK_DEADLINE_MS = 30_000
const SWAP_MODULE = pathToFileURL(join(import.meta.dirname, 'build-swap.ts')).href

/** A folder's files by their path in it (`/`-separated), with their text; `absent` when there is no folder. */
type Files = Record<string, string> | 'absent'

/** What `dist/` holds before a build. */
const OLD_FILES = {
	[BIN]: 'old',
	'old.js': 'old',
	'corpus/gone.json': 'old',
	'schemas/kept.json': 'old',
	'schemas/old.json': 'old',
}
/** What a build writes. */
const NEW_FILES = {
	[BIN]: 'new',
	'added.js': 'new',
	'schemas/kept.json': 'new',
	'types/added.d.ts': 'new',
}

function inDist(files: Record<string, string>): Record<string, string> {
	return Object.fromEntries(
		Object.entries(files).map(([path, text]) => [`${OUT_DIR}/${path}`, text]),
	)
}

function filesOf(folder: string): Files {
	if (!existsSync(folder)) return 'absent'
	const entries = readdirSync(folder, { recursive: true, withFileTypes: true })
	return Object.fromEntries(
		entries
			.filter((entry) => entry.isFile())
			.map(function fileEntry(entry): [string, string] {
				const path = join(entry.parentPath, entry.name)
				return [relative(folder, path).split(sep).join('/'), readFileSync(path, 'utf8')]
			}),
	)
}

function inodeOf(path: string): number | undefined {
	return existsSync(path) ? statSync(path).ino : undefined
}

/** The out dir the arguments of a build name, `dist` when none does. */
function outDirOf(args: readonly string[]): string {
	let folder = OUT_DIR
	args.forEach(function readArgument(argument, index) {
		const [flag, value] = argument.split('=')
		if (flag === '--out-dir' || flag === '--outDir' || flag === '-d')
			folder = value ?? args[index + 1] ?? folder
	})
	return folder
}

/** Empties `folder`, then writes `files` there. */
function writeBuild(params: { folder: string; files: Record<string, string> }): void {
	rmSync(params.folder, { recursive: true, force: true })
	mkdirSync(params.folder, { recursive: true })
	writeFiles({ root: params.folder, files: params.files })
}

/** The folders left in `node_modules/.cache/`. */
function cacheFoldersOf(root: string): string[] {
	const cache = join(root, CACHE)
	if (!existsSync(cache)) return []
	return readdirSync(cache, { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => entry.name)
}

/** Under `node_modules/.cache/`. */
function isAside(params: { root: string; folder: string }): boolean {
	return relative(params.root, params.folder).startsWith(`${CACHE}${sep}`)
}

type BuildParams = Parameters<RunBuild>[0]

type SwapOutcome = {
	/** the exit code answered; for a build a signal killed, whether a failure is answered */
	answered: number | 'a failure' | 'a success'
	/** `dist/` as the build found it once it had written its own output */
	distWhileBuilding: Files
	dist: Files
	/** `dist/` is the folder it was before the build, neither removed nor renamed */
	sameDistFolder: boolean
	/** `dist/cli.js` is the file the build wrote, moved there, not a copy written over */
	binMoved: boolean
	builtAside: boolean
	/** the swap lock was there while the build ran */
	lockedWhileBuilding: boolean
	foldersLeft: string[]
}

type SwapCase = {
	name: string
	files: Record<string, string>
	buildExitCode: number | null
	expected: SwapOutcome
}

const SWAP_CASES: SwapCase[] = [
	{
		name: 'a build that succeeds, dist/ present → the old files while it runs, only the new ones after, in the same dist/ folder',
		files: inDist(OLD_FILES),
		buildExitCode: 0,
		expected: {
			answered: 0,
			distWhileBuilding: OLD_FILES,
			dist: NEW_FILES,
			sameDistFolder: true,
			binMoved: true,
			builtAside: true,
			lockedWhileBuilding: false,
			foldersLeft: [],
		},
	},
	{
		name: 'a build that succeeds, no dist/ → the folder OUT_DIR names holds the new files',
		files: {},
		buildExitCode: 0,
		expected: {
			answered: 0,
			distWhileBuilding: 'absent',
			dist: NEW_FILES,
			sameDistFolder: false,
			binMoved: true,
			builtAside: true,
			lockedWhileBuilding: false,
			foldersLeft: [],
		},
	},
	{
		name: "a build that fails → dist/ as it was, the build's exit code answered",
		files: inDist(OLD_FILES),
		buildExitCode: 3,
		expected: {
			answered: 3,
			distWhileBuilding: OLD_FILES,
			dist: OLD_FILES,
			sameDistFolder: true,
			binMoved: false,
			builtAside: true,
			lockedWhileBuilding: false,
			foldersLeft: [],
		},
	},
	{
		name: 'a build a signal kills → dist/ as it was, a failure answered',
		files: inDist(OLD_FILES),
		buildExitCode: null,
		expected: {
			answered: 'a failure',
			distWhileBuilding: OLD_FILES,
			dist: OLD_FILES,
			sameDistFolder: true,
			binMoved: false,
			builtAside: true,
			lockedWhileBuilding: false,
			foldersLeft: [],
		},
	},
]

/** The package of the case, built once with the fake build, and what was seen. */
async function swapOutcome(testCase: SwapCase): Promise<SwapOutcome> {
	const root = temporaryFolder('dialecte-build-swap-')
	writeFiles({ root, files: testCase.files })
	const dist = join(root, OUT_DIR)
	const distBefore = inodeOf(dist)
	let distWhileBuilding: Files = 'absent'
	let buildFolder = ''
	let builtBin: number | undefined
	let lockedWhileBuilding = false

	function fakeBuild(params: BuildParams) {
		buildFolder = resolve(params.root, outDirOf(params.args))
		writeBuild({ folder: buildFolder, files: NEW_FILES })
		builtBin = inodeOf(join(buildFolder, BIN))
		distWhileBuilding = filesOf(join(params.root, OUT_DIR))
		lockedWhileBuilding = existsSync(join(params.root, SWAP_LOCK))
		return Promise.resolve(testCase.buildExitCode)
	}

	const exitCode = await buildAndSwap({ root, args: [], runBuild: fakeBuild })
	const killed = Number.isInteger(exitCode) && exitCode > 0 ? 'a failure' : 'a success'

	return {
		answered: testCase.buildExitCode === null ? killed : exitCode,
		distWhileBuilding,
		dist: filesOf(dist),
		sameDistFolder: distBefore !== undefined && inodeOf(dist) === distBefore,
		binMoved: inodeOf(join(dist, BIN)) === builtBin,
		builtAside: isAside({ root, folder: buildFolder }),
		lockedWhileBuilding,
		foldersLeft: cacheFoldersOf(root),
	}
}

type PassedCase = {
	name: string
	args: string[]
}

const PASSED_CASES: PassedCase[] = [
	['--out-dir', NAMED_FOLDER],
	[`--out-dir=${NAMED_FOLDER}`],
	['--outDir', NAMED_FOLDER],
	['-d', NAMED_FOLDER],
	['--watch', '--out-dir', NAMED_FOLDER],
].map(function namedOutDirCase(args): PassedCase {
	return {
		name: `arguments ${args.join(' ')} → passed unchanged, the build writes that folder, dist/ untouched`,
		args,
	}
})

type PassedOutcome = {
	exitCode: number
	passed: string[]
	dist: Files
	named: Files
}

/** The package built once with arguments that leave the build as it is, and what was seen. */
async function passedOutcome(testCase: PassedCase): Promise<PassedOutcome> {
	const root = temporaryFolder('dialecte-build-swap-')
	writeFiles({ root, files: inDist(OLD_FILES) })
	let passed: string[] = []

	function fakeBuild(params: BuildParams) {
		passed = [...params.args]
		writeBuild({ folder: resolve(params.root, outDirOf(params.args)), files: NEW_FILES })
		return Promise.resolve(0)
	}

	const exitCode = await buildAndSwap({ root, args: testCase.args, runBuild: fakeBuild })

	return {
		exitCode,
		passed,
		dist: filesOf(join(root, OUT_DIR)),
		named: filesOf(join(root, NAMED_FOLDER)),
	}
}

/** A package holding the old `dist/`, and a fake build of the new files. */
function oldPackage(): { root: string; runBuild: RunBuild; builds: () => number } {
	const root = temporaryFolder('dialecte-build-swap-')
	writeFiles({ root, files: inDist(OLD_FILES) })
	mkdirSync(join(root, CACHE), { recursive: true })
	let builds = 0
	function runBuild(params: BuildParams) {
		builds += 1
		writeBuild({ folder: resolve(params.root, outDirOf(params.args)), files: NEW_FILES })
		return Promise.resolve(0)
	}
	return { root, runBuild, builds: () => builds }
}

/** The message `run` is refused with, empty when it is not. */
function refusalOf(run: Promise<number>): Promise<string> {
	return run.then(
		() => '',
		(error: Error) => error.message,
	)
}

/** A second process holding the swap lock of `root` until released. */
function holdSwapLock(root: string) {
	const held = startHeldChild({
		folder: temporaryFolder('dialecte-swap-held-'),
		hold: HOLD_SCRIPT,
		release: RUN_LOCK_RELEASE_SCRIPT,
		holdMs: 0,
		args: [PID_LOCK_MODULE, join(root, SWAP_LOCK)],
	})
	onTestFinished(held.kill)
	return held
}

/** What a build finds when a live process holds the lock past its deadline. */
async function heldPastDeadlineOutcome() {
	const { root, runBuild } = oldPackage()
	const held = holdSwapLock(root)
	await held.ready
	const holder = readFileSync(join(root, SWAP_LOCK), 'utf8').split('\n')[0] ?? ''

	const refusal = await refusalOf(buildAndSwap({ root, args: [], runBuild, lockDeadlineMs: 100 }))

	return {
		namesHolder: refusal.includes(holder),
		dist: filesOf(join(root, OUT_DIR)),
		foldersLeft: cacheFoldersOf(root),
	}
}

/** A lock a second process holds for a while, then frees, well within the deadline. */
async function freedInTimeOutcome() {
	const { root, runBuild } = oldPackage()
	const late = join(root, OUT_DIR, 'late.js')
	const freed = join(temporaryFolder('dialecte-swap-freed-'), 'freed')
	const held = startHeldChild({
		folder: temporaryFolder('dialecte-swap-held-'),
		hold: HOLD_SCRIPT,
		// what the holder's own swap writes, just before it frees the lock: stale for the swap that waited
		release: `
			const { releasePidLock } = await import(args[0])
			writeFileSync(args[2], 'late')
			writeFileSync(args[3], '')
			releasePidLock({ lockPath: args[1] })
		`,
		holdMs: 1_000,
		args: [PID_LOCK_MODULE, join(root, SWAP_LOCK), late, freed],
	})
	onTestFinished(held.kill)
	await held.ready

	const exitCode = await buildAndSwap({
		root,
		args: [],
		runBuild,
		lockDeadlineMs: LOCK_DEADLINE_MS,
	})

	const freedBeforeTheAnswer = existsSync(freed)
	await held.exited

	return { exitCode, freedBeforeTheAnswer, dist: filesOf(join(root, OUT_DIR)) }
}

/** A lock left by a process that has ended. */
async function goneWriterOutcome() {
	const { root, runBuild } = oldPackage()
	const gone = spawnSync(process.execPath, ['-e', '']).pid
	writeFiles({ root, files: { [SWAP_LOCK]: `${gone}\n` } })

	const exitCode = await buildAndSwap({ root, args: [], runBuild, lockDeadlineMs: 100 })

	return {
		exitCode,
		dist: filesOf(join(root, OUT_DIR)),
		lockLeft: existsSync(join(root, SWAP_LOCK)),
	}
}

/** Two builds of one package one after the other. */
async function successiveOutcome() {
	const { root } = oldPackage()
	const folders: string[] = []
	for (const text of ['first', 'last']) {
		await buildAndSwap({
			root,
			args: [],
			runBuild: function namedBuild(params) {
				const folder = resolve(params.root, outDirOf(params.args))
				folders.push(folder)
				writeBuild({ folder, files: { [BIN]: text } })
				return Promise.resolve(0)
			},
		})
	}
	return { dist: filesOf(join(root, OUT_DIR)), buildFolders: new Set(folders).size }
}

/**
 * What a swap that fails midway leaves: `dist/schemas/` refuses every change, so a file cannot be moved into it nor
 * deleted from it.
 */
async function failedSwapOutcome() {
	const { root, runBuild } = oldPackage()
	const locked = join(root, OUT_DIR, 'schemas')
	chmodSync(locked, 0o555)
	onTestFinished(function unlockFolder() {
		chmodSync(locked, 0o755)
	})

	const refusal = await refusalOf(buildAndSwap({ root, args: [], runBuild }))

	const dist = filesOf(join(root, OUT_DIR))
	return {
		denied: /EACCES|EPERM/.test(refusal),
		bin: dist === 'absent' ? undefined : dist[BIN],
		staleFile: dist === 'absent' ? undefined : dist['old.js'],
		lockLeft: existsSync(join(root, SWAP_LOCK)),
		foldersLeft: cacheFoldersOf(root),
	}
}

/** Builds `files` in `root` with the fake build; the exit code, or the message it is refused with. */
function buildOf(params: {
	root: string
	files: Record<string, string>
}): Promise<number | string> {
	return buildAndSwap({
		root: params.root,
		args: [],
		runBuild: function namedBuild(build) {
			writeBuild({ folder: resolve(build.root, outDirOf(build.args)), files: params.files })
			return Promise.resolve(0)
		},
	}).catch((error: Error) => error.message)
}

/** Every file and folder of `folder` by its path in it, a folder ending in `/`. */
function entriesOf(folder: string): string[] {
	return readdirSync(folder, { recursive: true, withFileTypes: true })
		.map(function entryPath(entry) {
			const path = relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/')
			return entry.isDirectory() ? `${path}/` : path
		})
		.sort()
}

type ReshapedCase = {
	name: string
	/** what each build writes, in turn */
	builds: Record<string, string>[]
	entries: string[]
}

const RESHAPED_CASES: ReshapedCase[] = [
	{
		name: 'a file a, then a file a/b → exit 0 each, dist/ holds exactly the new files',
		builds: [
			{ [BIN]: 'bin', a: 'first' },
			{ [BIN]: 'bin', 'a/b': 'second' },
		],
		entries: ['a/', 'a/b', BIN],
	},
	{
		name: 'a file a/b, then a file a → exit 0 each, dist/ holds exactly the new files',
		builds: [
			{ [BIN]: 'bin', 'a/b': 'first' },
			{ [BIN]: 'bin', a: 'second' },
		],
		entries: ['a', BIN],
	},
	{
		name: 'a file a/b, then nothing there, then a file a → exit 0 each, the emptied folder pruned',
		builds: [
			{ [BIN]: 'bin', 'a/b': 'first', c: 'first' },
			{ [BIN]: 'bin', c: 'second' },
			{ [BIN]: 'bin', a: 'third' },
		],
		entries: ['a', BIN],
	},
	{
		name: 'a folder whose last file a build drops → pruned, its parents too',
		builds: [
			{ [BIN]: 'bin', 'd/e/f': 'first', c: 'first' },
			{ [BIN]: 'bin', c: 'second' },
		],
		entries: ['c', BIN],
	},
]

/** The builds of the case one after the other, and what `dist/` then holds. */
async function reshapedOutcome(testCase: ReshapedCase) {
	const root = temporaryFolder('dialecte-build-swap-')
	const answers: (number | string)[] = []
	for (const files of testCase.builds) {
		const answer = await buildOf({ root, files })
		answers.push(answer)
	}
	return { answers, entries: entriesOf(join(root, OUT_DIR)) }
}

type UnbuiltCase = {
	name: string
	args: string[]
	/** what the build writes before it exits 0 */
	files: Record<string, string>
	/** the exit code answered, or that it is refused in a line naming the bin */
	answered: number | 'refused naming the bin'
}

const ASKING_CASES: UnbuiltCase[] = ['--help', '-h', '--version', '-v'].map(
	function askingCase(flag): UnbuiltCase {
		return {
			name: `arguments ${flag}, a build that writes nothing → exit 0, dist/ as it was, no build folder left`,
			args: [flag],
			files: {},
			answered: 0,
		}
	},
)

const UNBUILT_CASES: UnbuiltCase[] = [
	...ASKING_CASES,
	{
		name: 'a build that writes nothing and exits 0 → refused naming the bin, dist/ as it was',
		args: [],
		files: {},
		answered: 'refused naming the bin',
	},
	{
		name: 'a build that writes files but no bin and exits 0 → refused naming the bin, dist/ as it was',
		args: [],
		files: { 'added.js': 'new' },
		answered: 'refused naming the bin',
	},
	{
		name: 'arguments --help, a build that writes files but no bin → refused naming the bin, dist/ as it was',
		args: ['--help'],
		files: { 'added.js': 'new' },
		answered: 'refused naming the bin',
	},
]

/** A build that exits 0 having written the case's files, and what was seen. */
async function unbuiltOutcome(testCase: UnbuiltCase) {
	const { root } = oldPackage()

	const answered = await buildAndSwap({
		root,
		args: testCase.args,
		runBuild: function partialBuild(params) {
			writeBuild({ folder: resolve(params.root, outDirOf(params.args)), files: testCase.files })
			return Promise.resolve(0)
		},
	}).catch(function refusedLine(error: Error) {
		const oneLine = !error.message.includes('\n') && !error.message.includes('ENOENT')
		return oneLine && error.message.includes(BIN) ? 'refused naming the bin' : error.message
	})

	return { answered, dist: filesOf(join(root, OUT_DIR)), foldersLeft: cacheFoldersOf(root) }
}

/** `Foo.js` built, then the same file as `foo.js`. */
async function renamedByCaseOutcome() {
	const root = temporaryFolder('dialecte-build-swap-')
	await buildOf({ root, files: { [BIN]: 'bin', 'Foo.js': 'first' } })
	const answer = await buildOf({ root, files: { [BIN]: 'bin', 'foo.js': 'second' } })
	const renamed = join(root, OUT_DIR, 'foo.js')
	return {
		answer,
		entries: entriesOf(join(root, OUT_DIR)),
		text: existsSync(renamed) ? readFileSync(renamed, 'utf8') : undefined,
	}
}

/** The name of a build folder of the process `pid`. */
function buildFolderOf(pid: number | undefined): string {
	return `dialecte-dist.build-${pid}-a1b2c3`
}

/** A build in a package holding the build folders of a gone process, of this one and of another live one. */
async function leftoverFoldersOutcome() {
	const { root, runBuild } = oldPackage()
	const gone = spawnSync(process.execPath, ['-e', '']).pid
	const other = spawn(process.execPath, ['-e', `setTimeout(() => {}, ${STORE_CASE_TIMEOUT})`], {
		stdio: 'ignore',
	})
	onTestFinished(function endOther() {
		other.kill('SIGKILL')
	})
	const owners = { gone, self: process.pid, other: other.pid }
	for (const pid of Object.values(owners))
		writeFiles({ root, files: { [`${CACHE}/${buildFolderOf(pid)}/${BIN}`]: 'left' } })

	await buildAndSwap({ root, args: [], runBuild })

	const left = cacheFoldersOf(root)
	return {
		gone: left.includes(buildFolderOf(owners.gone)),
		self: left.includes(buildFolderOf(owners.self)),
		other: left.includes(buildFolderOf(owners.other)),
		folders: left.length,
	}
}

/** How many files each of the two overlapping builds writes beside its bin, of each kind. */
const OVERLAP_FILES = 200

/**
 * One of two processes building one package: `args` are the swap module and the package. Its build writes the bin,
 * files both builds name and files of its own, each holding the writer's number.
 */
const OVERLAP_SCRIPT = `
	const { mkdirSync } = await import('node:fs')
	const { resolve } = await import('node:path')
	const [swapModule, root] = args
	const { buildAndSwap } = await import(swapModule)
	const exitCode = await buildAndSwap({
		root,
		args: [],
		lockDeadlineMs: ${LOCK_DEADLINE_MS},
		runBuild: async (params) => {
			let out = '${OUT_DIR}'
			params.args.forEach((argument, index) => {
				const [flag, value] = argument.split('=')
				if (['--out-dir', '--outDir', '-d'].includes(flag)) out = value ?? params.args[index + 1]
			})
			const folder = resolve(params.root, out)
			mkdirSync(folder, { recursive: true })
			writeFileSync(join(folder, '${BIN}'), number)
			for (let file = 0; file < ${OVERLAP_FILES}; file++) {
				writeFileSync(join(folder, 'shared-' + file + '.js'), number)
				writeFileSync(join(folder, 'own-' + number + '-' + file + '.js'), number)
			}
			return 0
		},
	})
	process.exit(exitCode)
`

/** The `dist/` one of the two overlapping builds leaves when it is whole. */
function wholeBuildOf(number: string): Record<string, string> {
	const files: Record<string, string> = { [BIN]: number }
	for (let file = 0; file < OVERLAP_FILES; file++) {
		files[`shared-${file}.js`] = number
		files[`own-${number}-${file}.js`] = number
	}
	return files
}

function sortedText(files: Files): string {
	return JSON.stringify(files === 'absent' ? files : Object.entries(files).sort())
}

async function overlapOutcome() {
	const { root } = oldPackage()
	let binAlwaysThere = true

	const { outcomes } = await runTwoWriters({
		folder: temporaryFolder('dialecte-swap-writers-'),
		script: OVERLAP_SCRIPT,
		args: [SWAP_MODULE, root],
		observe: function watchBin() {
			binAlwaysThere &&= existsSync(join(root, OUT_DIR, BIN))
		},
	})
	const dist = sortedText(filesOf(join(root, OUT_DIR)))

	return {
		outcomes,
		binAlwaysThere,
		oneWholeBuild: ['1', '2'].some((number) => sortedText(wholeBuildOf(number)) === dist),
		foldersLeft: cacheFoldersOf(root),
	}
}

describe('buildAndSwap', () => {
	it.each(SWAP_CASES)('$name', async (testCase) => {
		await expect(swapOutcome(testCase)).resolves.toEqual(testCase.expected)
	})

	it.each(UNBUILT_CASES)('$name', async (testCase) => {
		await expect(unbuiltOutcome(testCase)).resolves.toEqual({
			answered: testCase.answered,
			dist: OLD_FILES,
			foldersLeft: [],
		})
	})

	it.each(PASSED_CASES)('$name', async (testCase) => {
		await expect(passedOutcome(testCase)).resolves.toEqual({
			exitCode: 0,
			passed: testCase.args,
			dist: OLD_FILES,
			named: NEW_FILES,
		})
	})

	it('arguments --watch without an out folder → refused naming npm run dev, nothing built', async () => {
		const { root, runBuild, builds } = oldPackage()

		const refusal = await refusalOf(buildAndSwap({ root, args: ['--watch'], runBuild }))

		expect({
			namesDev: refusal.includes('npm run dev'),
			builds: builds(),
			dist: filesOf(join(root, OUT_DIR)),
		}).toEqual({ namesDev: true, builds: 0, dist: OLD_FILES })
	})

	it('a build after another → each in a fresh folder, dist/ holds the last one', async () => {
		await expect(successiveOutcome()).resolves.toEqual({
			dist: { [BIN]: 'last' },
			buildFolders: 2,
		})
	})

	it.each(RESHAPED_CASES)('$name', async (testCase) => {
		await expect(reshapedOutcome(testCase)).resolves.toEqual({
			answers: testCase.builds.map(() => 0),
			entries: testCase.entries,
		})
	})

	it('a file renamed only by letter case between builds → dist/ holds it under its new name', async () => {
		await expect(renamedByCaseOutcome()).resolves.toEqual({
			answer: 0,
			entries: [BIN, 'foo.js'],
			text: 'second',
		})
	})

	it('build folders left in node_modules/.cache → the gone process one swept, live ones left', async () => {
		await expect(leftoverFoldersOutcome()).resolves.toEqual({
			gone: false,
			self: true,
			other: true,
			folders: 2,
		})
	})

	// a folder's mode refuses neither root nor Windows
	it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)(
		'a swap that fails midway → rejected, the built cli neither replaced nor deleted, the stale files still there, the lock freed',
		async () => {
			await expect(failedSwapOutcome()).resolves.toEqual({
				denied: true,
				bin: 'old',
				staleFile: 'old',
				lockLeft: false,
				foldersLeft: [],
			})
		},
	)
})

describe('buildAndSwap, the swap lock', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('two processes building at once → one whole build in dist/, the cli there throughout, no build folder left', async () => {
		await expect(overlapOutcome()).resolves.toEqual({
			outcomes: [
				{ exit: 0, stderr: '' },
				{ exit: 0, stderr: '' },
			],
			binAlwaysThere: true,
			oneWholeBuild: true,
			foldersLeft: [],
		})
	})

	it('a live holder that frees the lock before the deadline → waited for, then swapped', async () => {
		await expect(freedInTimeOutcome()).resolves.toEqual({
			exitCode: 0,
			freedBeforeTheAnswer: true,
			dist: NEW_FILES,
		})
	})

	it('a live holder past the deadline → refused by its pid, dist/ as it was, no build folder left', async () => {
		await expect(heldPastDeadlineOutcome()).resolves.toEqual({
			namesHolder: true,
			dist: OLD_FILES,
			foldersLeft: [],
		})
	})

	it('a lock left by a gone writer → taken over, swapped, the lock freed', async () => {
		await expect(goneWriterOutcome()).resolves.toEqual({
			exitCode: 0,
			dist: NEW_FILES,
			lockLeft: false,
		})
	})
})

/** How long the entry may run before it is killed. */
const ENTRY_BOUND_MS = 60_000
const ENTRY_MARKER = 'tsup-ran'

/**
 * A scratch package holding a copy of `src/` without its tests, made when the first case asks and shared by the
 * entry's cases: the entry run there builds the copy, never this checkout.
 */
function sharedEntryPackage(): () => string {
	let root: string | undefined
	afterAll(function removeEntryPackage() {
		if (root) rmSync(root, { recursive: true, force: true })
	})
	return function entryPackage(): string {
		if (root) return root
		root = mkdtempSync(join(tmpdir(), 'dialecte-build-entry-'))
		cpSync(join(PACKAGE_ROOT, 'src'), join(root, 'src'), {
			recursive: true,
			filter: (source) => !source.endsWith('.test.ts'),
		})
		writeFiles({
			root,
			files: {
				'package.json': '{ "type": "module" }\n',
				'node_modules/tsup/package.json':
					'{ "name": "tsup", "bin": { "tsup": "dist/cli-default.js" } }\n',
			},
		})
		return root
	}
}

/** The fake `tsup`: notes that it ran in the package, then does `body`. */
function fakeTsup(body: string): string {
	return `
		const fs = require('node:fs')
		const path = require('node:path')
		const root = path.resolve(__dirname, '../../..')
		fs.writeFileSync(path.join(root, '${ENTRY_MARKER}'), '')
		${body}
	`
}

/** Writes the bin in the out folder the arguments name, `dist` when none does. */
const WRITES_BUILD = `
	let out = '${OUT_DIR}'
	process.argv.slice(2).forEach((argument, index, args) => {
		const [flag, value] = argument.split('=')
		if (['--out-dir', '--outDir', '-d'].includes(flag)) out = value ?? args[index + 1]
	})
	fs.mkdirSync(path.resolve(root, out), { recursive: true })
	fs.writeFileSync(path.join(path.resolve(root, out), '${BIN}'), 'new')
`

type EntryOutcome = {
	/** the entry's exit code, or that it is a failure when which one is not pinned */
	exit: number | 'a failure' | null
	namesDev: boolean
	tsupRan: boolean
	dist: Files
}

type EntryCase = {
	name: string
	args: string[]
	tsup: string
	/** any nonzero exit code is expected */
	anyFailure: boolean
	expected: EntryOutcome
}

const ENTRY_DIST = { [BIN]: 'old', 'old.js': 'old' }

const ENTRY_CASES: EntryCase[] = [
	{
		name: '--watch without an out folder → a failure, stderr naming npm run dev, tsup never run',
		args: ['--watch'],
		tsup: WRITES_BUILD,
		anyFailure: true,
		expected: { exit: 'a failure', namesDev: true, tsupRan: false, dist: ENTRY_DIST },
	},
	{
		name: "a tsup that fails → the entry exits with tsup's code, dist/ as it was",
		args: [],
		tsup: 'process.exit(3)',
		anyFailure: false,
		expected: { exit: 3, namesDev: false, tsupRan: true, dist: ENTRY_DIST },
	},
	{
		name: 'a tsup a signal kills → a failure, dist/ as it was',
		args: [],
		tsup: "process.kill(process.pid, 'SIGKILL')",
		anyFailure: true,
		expected: { exit: 'a failure', namesDev: false, tsupRan: true, dist: ENTRY_DIST },
	},
	{
		name: 'a tsup that writes into the out folder it is given → exit 0, the file in dist/',
		args: [],
		tsup: WRITES_BUILD,
		anyFailure: false,
		expected: { exit: 0, namesDev: false, tsupRan: true, dist: { [BIN]: 'new' } },
	},
	{
		name: 'a tsup that writes nothing for --help → exit 0, dist/ as it was',
		args: ['--help'],
		tsup: '',
		anyFailure: false,
		expected: { exit: 0, namesDev: false, tsupRan: true, dist: ENTRY_DIST },
	},
	{
		name: 'a tsup that exits 0 without writing the bin → a failure, dist/ as it was',
		args: [],
		tsup: '',
		anyFailure: true,
		expected: { exit: 'a failure', namesDev: false, tsupRan: true, dist: ENTRY_DIST },
	},
]

/** The entry run in the shared package, with the case's `tsup` and a `dist/` of its own, and what was seen. */
function entryOutcome(params: { root: string; testCase: EntryCase }): EntryOutcome {
	const { root, testCase } = params
	const marker = join(root, ENTRY_MARKER)
	rmSync(marker, { force: true })
	rmSync(join(root, OUT_DIR), { recursive: true, force: true })
	writeFiles({
		root,
		files: {
			...inDist(ENTRY_DIST),
			'node_modules/tsup/dist/cli-default.js': fakeTsup(testCase.tsup),
		},
	})

	const run = spawnSync(
		process.execPath,
		[join(root, 'src', 'lib', 'release', 'build-main.ts'), ...testCase.args],
		{ cwd: root, encoding: 'utf8', timeout: ENTRY_BOUND_MS },
	)
	const failed = run.status !== null && run.status > 0

	return {
		exit: testCase.anyFailure && failed ? 'a failure' : run.status,
		namesDev: run.stderr.includes('npm run dev'),
		tsupRan: existsSync(marker),
		dist: filesOf(join(root, OUT_DIR)),
	}
}

describe('build-main.ts', { timeout: STORE_CASE_TIMEOUT }, () => {
	const entryPackage = sharedEntryPackage()

	it.each(ENTRY_CASES)('$name', (testCase) => {
		expect(entryOutcome({ root: entryPackage(), testCase })).toEqual(testCase.expected)
	})
})

describe("the package's build script", () => {
	it('npm run build → runs the build-and-swap entry, not tsup in place', () => {
		const manifest = JSON.parse(readFileSync(join(PACKAGE_ROOT, 'package.json'), 'utf8')) as {
			scripts: { build: string }
		}

		expect(manifest.scripts.build).toBe('node src/lib/release/build-main.ts')
	})
})
