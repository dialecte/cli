/** The gate sequence: one counter per store, numbers taken under its lock, a damaged counter never restarted. */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { SCRATCH_REPOSITORY_TIMEOUT } from '../../../test/scratch-checks.constants.ts'
import { createScratchRepository, temporaryFolder } from '../../../test/scratch-repository.ts'
import { addWorktree, commonGitDirOf } from '../../../test/scratch-tree.ts'
import { processStartTime } from '../process-start-time.ts'
import {
	GATE_SEQUENCE_FILE,
	GATE_SEQUENCE_LOCK_FILE,
	GATE_SEQUENCE_LOST,
} from './gate-sequence.constants.ts'
import {
	currentGateSeq,
	isLotWorktree,
	nextGateSeq,
	resolveGateStore,
	withGateSequence,
} from './gate-sequence.ts'

import { describe, expect, it } from 'vitest'

import type { GateStore } from './gate-sequence.types.ts'

const TREE = 'a'.repeat(40)

/** A row of the counter never restarted: the files of the common dir, the number refused, the counter left. */
type DamagedCounterRow = [
	title: string,
	given: { files: Record<string, string>; highest: number; counter: string | undefined },
]

/** A gate record as a store or record file holds it, numbered `seq`. */
function numberedRecord(seq: number): Record<string, unknown> {
	return {
		mode: 'fast',
		at: '2026-01-01T00:00:00.000Z',
		head: 'e'.repeat(40),
		stateHash: 'f'.repeat(64),
		steps: [{ name: 'check', status: 'passed', counts: {} }],
		key: {
			tree: TREE,
			lockHash: 'b'.repeat(64),
			commandHash: 'c'.repeat(64),
			linked: 'd'.repeat(64),
		},
		seq,
	}
}

/** A lot's `tests.json` whose gate part is numbered `seq`. */
function testsFileNumbered(seq: number): Record<string, unknown> {
	return {
		schema: 2,
		gate: {
			mode: 'fast',
			at: '2026-01-01T00:00:00.000Z',
			head: 'e'.repeat(40),
			stateHash: 'f'.repeat(64),
			seq,
			failures: [],
		},
	}
}

function repository(): string {
	return createScratchRepository({ 'src/a.ts': 'export {}\n' })
}

/** The store of `root` with no store given, in no lot's worktree. */
function ownStoreOf(root: string): GateStore {
	const answer = resolveGateStore({ root, lotWorktree: false })
	if ('refused' in answer) throw new Error(answer.refused)
	return answer
}

/** The counter's text in `commonDir`, or undefined when there is none. */
function counterOf(commonDir: string): string | undefined {
	const path = join(commonDir, GATE_SEQUENCE_FILE)
	return existsSync(path) ? readFileSync(path, 'utf8') : undefined
}

/** Writes each file of `files` (paths relative to `commonDir`), its folders made. */
function writeCommonFiles(params: { commonDir: string; files: Record<string, string> }): void {
	for (const [path, text] of Object.entries(params.files)) {
		const target = join(params.commonDir, path)
		mkdirSync(dirname(target), { recursive: true })
		writeFileSync(target, text)
	}
}

/** The pid of a process that ran and is gone: no live process holds it. */
function deadPid(): number {
	const child = spawnSync(process.execPath, ['-e', ''])
	if (child.pid === undefined) throw new Error('no pid for the child process')
	return child.pid
}

/** The real start time of a live process. */
function startTimeOf(pid: number): string {
	const started = processStartTime(pid)
	if (started === undefined) throw new Error(`no start time for pid ${pid}`)
	return started
}

/** The message `act` threw, or undefined when it threw nothing. */
function thrownMessageOf(act: () => unknown): string | undefined {
	try {
		act()
		return undefined
	} catch (error) {
		return (error as Error).message
	}
}

/** A store in a folder of the test's own (no repository), and the path of its sequence's lock. */
function looseStore(): { store: GateStore; lockPath: string } {
	const commonDir = temporaryFolder('dialecte-gate-sequence-')
	return {
		store: { commonDir, rehearsal: false },
		lockPath: join(commonDir, GATE_SEQUENCE_LOCK_FILE),
	}
}

/** Not a row: a hold's `run` answering a promise does not compile (its lock is released before the promise settles). */
function _asyncRunRefused(store: GateStore): void {
	// @ts-expect-error a hold's run is synchronous
	withGateSequence({ store, run: async () => 1 })
}

describe('the gate sequence: numbers', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('S-1: no counter, no record → two numbers in one hold are 1 and 2, the counter holds 2, and the current number then is 2', () => {
		const root = repository()
		const store = ownStoreOf(root)

		const numbers = withGateSequence({
			store,
			run: (held) => [nextGateSeq(held), nextGateSeq(held)],
		})
		const counter = counterOf(store.commonDir)
		const current = withGateSequence({ store, run: (held) => currentGateSeq(held) })

		expect({ numbers, counter, current }).toEqual({
			numbers: { ran: [1, 2] },
			counter: '2',
			current: { ran: 2 },
		})
	})

	it('S-2: one hold from the main worktree, one from a linked one → 1 then 2, the counter in the common dir', () => {
		const root = repository()
		const linked = addWorktree(root)

		const first = withGateSequence({ store: ownStoreOf(root), run: nextGateSeq })
		const second = withGateSequence({ store: ownStoreOf(linked), run: nextGateSeq })

		expect({ first, second, counter: counterOf(commonGitDirOf(root)) }).toEqual({
			first: { ran: 1 },
			second: { ran: 2 },
			counter: '2',
		})
	})
})

describe('the gate sequence: a lock already there', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it.each([
		[
			'S-3: the lock names the parent process by its real start time, no wait → refused naming the lock and that pid, run not called, the lock left',
			{
				lockText: () => `${process.ppid}\n${startTimeOf(process.ppid)}\n`,
				expected: (lockPath: string) => ({
					answer: { refused: `${lockPath} is held by pid ${process.ppid} for over 0 s` },
					called: false,
					lockLeft: true,
				}),
			},
		],
		[
			'S-4: the lock names a dead pid → run called, the lock gone after',
			{
				lockText: () => `${deadPid()}\nSat Jan  1 00:00:00 2000\n`,
				expected: () => ({ answer: { ran: true }, called: true, lockLeft: false }),
			},
		],
	])('%s', (_title, { lockText, expected }) => {
		const store = ownStoreOf(repository())
		const lockPath = join(store.commonDir, GATE_SEQUENCE_LOCK_FILE)
		writeFileSync(lockPath, lockText())
		let called = false

		const answer = withGateSequence({
			store,
			waitMs: 0,
			run: function markCalled() {
				called = true
				return true
			},
		})

		expect({ answer, called, lockLeft: existsSync(lockPath) }).toEqual(expected(lockPath))
	})
})

describe(
	'the gate sequence: a counter never restarted silently',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it.each<DamagedCounterRow>([
			[
				'S-5: the counter holds abc, a store file holds a record numbered 7 → refused naming the counter and 7, the counter left',
				{
					files: {
						[GATE_SEQUENCE_FILE]: 'abc',
						[`dialecte-checks/${TREE}.json`]: `${JSON.stringify([numberedRecord(7)], null, 2)}\n`,
					},
					highest: 7,
					counter: 'abc',
				},
			],
			[
				"S-5b: no counter, a worktree's fast record numbered 4 → refused naming 4, no counter written",
				{
					files: { 'dialecte-gate-fast.json': `${JSON.stringify(numberedRecord(4), null, 2)}\n` },
					highest: 4,
					counter: undefined,
				},
			],
			[
				"S-5b: no counter, a linked worktree's fast record numbered 5 → refused naming 5, no counter written",
				{
					files: {
						'worktrees/wt1/dialecte-gate-fast.json': `${JSON.stringify(numberedRecord(5), null, 2)}\n`,
					},
					highest: 5,
					counter: undefined,
				},
			],
			[
				"S-5c: no counter, no record file, a lot's tests.json whose gate part is numbered 9 → refused naming 9",
				{
					files: {
						'dialecte-lots/0001-x/tests.json': `${JSON.stringify(testsFileNumbered(9), null, 2)}\n`,
					},
					highest: 9,
					counter: undefined,
				},
			],
		])('%s', (_title, { files, highest, counter }) => {
			const store = ownStoreOf(repository())
			writeCommonFiles({ commonDir: store.commonDir, files })
			const counterPath = join(store.commonDir, GATE_SEQUENCE_FILE)
			let called = false

			const answer = withGateSequence({
				store,
				run: function markCalled() {
					called = true
				},
			})

			expect({ answer, called, counter: counterOf(store.commonDir) }).toEqual({
				answer: {
					refused: `${counterPath} is missing or damaged, yet gate records reach ${highest}: restore it to at least that`,
				},
				called: false,
				counter,
			})
		})
	},
)

describe('the gate sequence: a given store', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it.each([
		[
			"S-6: another repository's common dir given as the check store",
			{ given: (other: string) => ({ checkStore: commonGitDirOf(other) }) },
		],
		[
			'S-6b: another repository given as the store root',
			{ given: (other: string) => ({ storeRoot: other }) },
		],
	])(
		'%s → a rehearsal whose counter is in the other common dir, none in the own',
		(_title, { given }) => {
			const root = repository()
			const other = repository()

			const store = resolveGateStore({ root, lotWorktree: false, ...given(other) })
			const numbered = 'refused' in store ? store : withGateSequence({ store, run: nextGateSeq })

			expect({
				store,
				numbered,
				other: counterOf(commonGitDirOf(other)),
				own: counterOf(commonGitDirOf(root)),
			}).toEqual({
				store: { commonDir: commonGitDirOf(other), rehearsal: true },
				numbered: { ran: 1 },
				other: '1',
				own: undefined,
			})
		},
	)

	it("S-10: a lot's worktree given another repository's common dir as the check store → refused", () => {
		const root = repository()
		const other = repository()

		const store = resolveGateStore({ root, lotWorktree: true, checkStore: commonGitDirOf(other) })

		expect(store).toEqual({
			refused: "a lot worktree uses the repository's check store; unset DIALECTE_CHECK_STORE",
		})
	})
})

describe('the gate sequence: the lock around run', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('S-8: run throws a plain error → the lock is there inside run, the error propagates, the lock is gone after', () => {
		const store = ownStoreOf(repository())
		const lockPath = join(store.commonDir, GATE_SEQUENCE_LOCK_FILE)
		let lockInside = false

		const message = thrownMessageOf(() =>
			withGateSequence({
				store,
				run: function throwInside() {
					lockInside = existsSync(lockPath)
					throw new Error('run failed')
				},
			}),
		)

		expect({ lockInside, message, lockAfter: existsSync(lockPath) }).toEqual({
			lockInside: true,
			message: 'run failed',
			lockAfter: false,
		})
	})

	it('S-9: a hold nested in run → throws that a hold never nests, the outer lock gone after', () => {
		const store = ownStoreOf(repository())
		const lockPath = join(store.commonDir, GATE_SEQUENCE_LOCK_FILE)

		const message = thrownMessageOf(() =>
			withGateSequence({ store, run: () => withGateSequence({ store, run: nextGateSeq }) }),
		)

		expect({ message, lockAfter: existsSync(lockPath) }).toEqual({
			message: `${lockPath} is held by this process already: a hold never nests`,
			lockAfter: false,
		})
	})
})

describe('the gate sequence: a lock the run does not hold', () => {
	it('OL-4: the lock is the parent pid with no start time, no wait → refused naming that pid and the lock, with the line to clear it', () => {
		const { store, lockPath } = looseStore()
		writeFileSync(lockPath, `${process.ppid}\n\n`)

		const answer = withGateSequence({ store, waitMs: 0, run: () => true })

		expect(answer).toEqual({
			refused: `${lockPath} is held by pid ${process.ppid} for over 0 s; its start time is not recorded: if process ${process.ppid} is not running this cli, remove ${lockPath}`,
		})
	})

	it("RC-2: run replaces the lock with the parent's text, then numbers → refused as lost, the counter unchanged, the parent's lock kept", () => {
		const { store, lockPath } = looseStore()
		const parentLock = `${process.ppid}\n${startTimeOf(process.ppid)}\n`
		withGateSequence({ store, run: nextGateSeq })

		const answer = withGateSequence({
			store,
			run: function replaceThenNumber(held) {
				writeFileSync(lockPath, parentLock)
				return nextGateSeq(held)
			},
		})

		expect({
			answer,
			counter: counterOf(store.commonDir),
			lock: existsSync(lockPath) ? readFileSync(lockPath, 'utf8') : undefined,
		}).toEqual({ answer: { refused: GATE_SEQUENCE_LOST }, counter: '1', lock: parentLock })
	})
})

describe("isLotWorktree: a lot's own worktree, failing closed", () => {
	it("S-10b: a lot folder found, a lot store that cannot be read, no lot's worktree → true, true, false", () => {
		const lookups = [
			{ folder: '/repo/.git/dialecte-lots/0001-x' },
			{ warning: '! tests.json not written: unreadable' },
			undefined,
		]

		expect(lookups.map((lookup) => isLotWorktree(lookup))).toEqual([true, true, false])
	})
})
