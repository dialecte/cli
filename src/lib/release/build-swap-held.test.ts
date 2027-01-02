/**
 * The swap of `npm run build` when a file of `dist/` is held: `renameSync` is stood in for, so a case holds a file for
 * as many tries as it says, and the platform is the one the case names.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'

import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { createSystemClock } from '../progress/system-clock.ts'
import { OUT_DIR, SWAP_LOCK } from './build-swap.constants.ts'
import { buildAndSwap } from './build-swap.ts'

import { describe, expect, it, onTestFinished, vi } from 'vitest'

import type { Clock } from '../progress/clock.types.ts'

/** What stands before a rename into `dist/`: throws to hold the file, named `/`-separated from `dist/`. */
const renameHook = vi.hoisted(() => ({ before: undefined as undefined | ((file: string) => void) }))
vi.mock('node:fs', async (importOriginal) => {
	const actual = await importOriginal<typeof import('node:fs')>()
	return {
		...actual,
		renameSync: (...args: Parameters<typeof actual.renameSync>) => {
			const file = String(args[1]).split(`${sep}dist${sep}`)[1]
			if (file !== undefined) renameHook.before?.(file.split(sep).join('/'))
			return actual.renameSync(...args)
		},
	}
})

const BIN = 'cli.js'
const NEXT = 'schemas/next.json'
const FOREVER = Number.POSITIVE_INFINITY

type HeldCase = {
	name: string
	platform: NodeJS.Platform
	code: string
	/** how long each file is held, by the clock of the case */
	heldMs: Record<string, number>
	expected: {
		/** the exit code, or the message of what the build rejected with: the very error of the last refused try */
		answered: number | string
		/** how often each held file was tried, and how long the swap slept in all */
		tries: Record<string, number>
		sleptMs: number
		bin: string
		lockLeft: boolean
		foldersLeft: number
	}
}

function onPlatform(platform: NodeJS.Platform): void {
	const own = Object.getOwnPropertyDescriptor(process, 'platform')
	Object.defineProperty(process, 'platform', { ...own, value: platform })
	onTestFinished(function ownPlatform() {
		if (own) Object.defineProperty(process, 'platform', own)
	})
}

/** A clock that only moves when slept on. */
function sleptClock(): { clock: Clock; slept: () => number } {
	let slept = 0
	const clock: Clock = {
		...createSystemClock(),
		now: () => slept,
		sleep: function sleepOn(milliseconds) {
			slept += milliseconds
		},
	}
	return { clock, slept: () => slept }
}

async function heldOutcome(testCase: Omit<HeldCase, 'name' | 'expected'>) {
	const root = temporaryFolder('dialecte-build-swap-')
	writeFiles({ root, files: { [`${OUT_DIR}/${BIN}`]: 'old', [`${OUT_DIR}/${NEXT}`]: 'old' } })
	const { clock, slept } = sleptClock()
	const tries: Record<string, number> = {}
	const firstTry: Record<string, number> = {}
	let lastRefusal: Error | undefined
	onPlatform(testCase.platform)
	onTestFinished(function freeFiles() {
		renameHook.before = undefined
	})
	renameHook.before = function holdFile(file) {
		const heldMs = testCase.heldMs[file]
		if (heldMs === undefined) return
		tries[file] = (tries[file] ?? 0) + 1
		firstTry[file] ??= slept()
		if (slept() - firstTry[file] >= heldMs) return
		lastRefusal = Object.assign(new Error(`${file} held, try ${tries[file]}`), {
			code: testCase.code,
		})
		throw lastRefusal
	}

	const answered = await buildAndSwap({
		root,
		args: [],
		clock,
		runBuild: function newBuild(build) {
			const folder = resolve(build.root, build.args[1] ?? '')
			writeFiles({ root: folder, files: { [BIN]: 'new', [NEXT]: 'new' } })
			return Promise.resolve(0)
		},
	}).catch(function refusedWith(error: Error) {
		return error === lastRefusal ? error.message : `not the last refusal: ${error.message}`
	})

	return {
		answered,
		tries,
		sleptMs: slept(),
		bin: readFileSync(join(root, OUT_DIR, BIN), 'utf8'),
		lockLeft: existsSync(join(root, SWAP_LOCK)),
		foldersLeft: readdirSync(join(root, 'node_modules', '.cache')).length,
	}
}

const SWAPPED = { answered: 0, bin: 'new', lockLeft: false, foldersLeft: 0 }
const REFUSED = { bin: 'old', lockLeft: false, foldersLeft: 0 }

const HELD_CASES: HeldCase[] = [
	...['EPERM', 'EACCES', 'EBUSY'].map(function heldFor(code): HeldCase {
		return {
			name: `win32, the bin held for 50 ms with ${code} → tried again until free, swapped`,
			platform: 'win32',
			code,
			heldMs: { [BIN]: 50 },
			expected: { ...SWAPPED, tries: { [BIN]: 3 }, sleptMs: 50 },
		}
	}),
	{
		name: 'win32, two files held for 4 s each → each has its own time, swapped',
		platform: 'win32',
		code: 'EPERM',
		heldMs: { [NEXT]: 4_000, [BIN]: 4_000 },
		expected: { ...SWAPPED, tries: { [NEXT]: 161, [BIN]: 161 }, sleptMs: 8_000 },
	},
	{
		name: 'win32, the bin held for good → given up after 5 s with the last error as it is, the lock freed',
		platform: 'win32',
		code: 'EPERM',
		heldMs: { [BIN]: FOREVER },
		expected: {
			...REFUSED,
			answered: `${BIN} held, try 201`,
			tries: { [BIN]: 201 },
			sleptMs: 5_000,
		},
	},
	{
		name: 'win32, the bin refused with ENOSPC → not tried again',
		platform: 'win32',
		code: 'ENOSPC',
		heldMs: { [BIN]: FOREVER },
		expected: { ...REFUSED, answered: `${BIN} held, try 1`, tries: { [BIN]: 1 }, sleptMs: 0 },
	},
	{
		name: 'linux, the bin refused with EPERM → not tried again',
		platform: 'linux',
		code: 'EPERM',
		heldMs: { [BIN]: FOREVER },
		expected: { ...REFUSED, answered: `${BIN} held, try 1`, tries: { [BIN]: 1 }, sleptMs: 0 },
	},
]

describe('buildAndSwap, a file of dist/ held', () => {
	it.each(HELD_CASES)('$name', async (testCase) => {
		await expect(heldOutcome(testCase)).resolves.toEqual(testCase.expected)
	})
})
