/**
 * Two real node processes that write at the same instant: each says it is ready, both wait for the barrier file the
 * parent creates once both are ready, then run the same script. The parent can observe between polls (a third
 * reader). The pattern of the two-process cases of the event writer, once.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { lockWriterOfText } from '../src/lib/pid-lock.ts'
import { temporaryFolder } from './scratch-repository.ts'
import {
	BARRIER_FILE,
	HELD_READY_FILE,
	HOLD_SCRIPT,
	PID_LOCK_MODULE,
	READY_FILE_PREFIX,
	RUN_LOCK_FILE,
	RUN_LOCK_RELEASE_FILE,
	RUN_LOCK_RELEASE_SCRIPT,
	TWO_WRITERS_BOUND_MS,
	TWO_WRITERS_POLL_MS,
	WRITER_NUMBERS,
} from './two-writers.constants.ts'

import type {
	HeldChild,
	HeldChildParams,
	HeldRunLock,
	TwoWritersParams,
	TwoWritersResult,
	WriterOutcome,
} from './two-writers.types.ts'

/** The wrapper every writer runs: ready, wait for the barrier, then the script. */
function wrappedScript(script: string): string {
	return `
		import { existsSync, writeFileSync } from 'node:fs'
		import { join } from 'node:path'
		const [number, folder, ...args] = process.argv.slice(1)
		writeFileSync(join(folder, '${READY_FILE_PREFIX}' + number), '')
		while (!existsSync(join(folder, '${BARRIER_FILE}'))) await new Promise((r) => setTimeout(r, 1))
		${script}
	`
}

function sleep(milliseconds: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, milliseconds))
}

function startWriter(params: {
	number: number
	folder: string
	source: string
	args: readonly string[]
	children: ChildProcess[]
}): Promise<WriterOutcome> {
	return new Promise((resolve) => {
		const child = spawn(
			process.execPath,
			[
				'--input-type=module',
				'-e',
				params.source,
				String(params.number),
				params.folder,
				...params.args,
			],
			{ stdio: ['ignore', 'ignore', 'pipe'] },
		)
		params.children.push(child)
		let stderr = ''
		child.stderr?.on('data', (chunk) => (stderr += String(chunk)))
		child.on('exit', (code) => resolve({ exit: code, stderr: stderr.slice(0, 800) }))
		child.on('error', (error) => resolve({ exit: null, stderr: String(error) }))
	})
}

async function waitUntil(params: { done: () => boolean; deadline: number }): Promise<void> {
	while (!params.done() && Date.now() < params.deadline) await sleep(TWO_WRITERS_POLL_MS)
}

/**
 * Runs `script` in two node processes at the same instant. Resolves when both ended (killed past the bound); the
 * children it started are the only ones it ever signals, by handle.
 */
export async function runTwoWriters(params: TwoWritersParams): Promise<TwoWritersResult> {
	const children: ChildProcess[] = []
	const deadline = Date.now() + TWO_WRITERS_BOUND_MS
	let observed = 0
	try {
		let ended = 0
		const outcomes = WRITER_NUMBERS.map((number) =>
			startWriter({
				number,
				folder: params.folder,
				source: wrappedScript(params.script),
				args: params.args,
				children,
			}).then((outcome) => {
				ended += 1
				return outcome
			}),
		)
		await waitUntil({
			done: () =>
				WRITER_NUMBERS.every((number) =>
					existsSync(join(params.folder, `${READY_FILE_PREFIX}${number}`)),
				) || ended === WRITER_NUMBERS.length,
			deadline,
		})
		writeFileSync(join(params.folder, BARRIER_FILE), '')
		await waitUntil({
			done: () => {
				params.observe?.()
				observed += 1
				return ended === WRITER_NUMBERS.length
			},
			deadline,
		})
		// a writer still alive past the deadline is hung: killed here, by handle, so the outcomes below settle
		for (const child of children) if (child.exitCode === null) child.kill('SIGKILL')
		return { outcomes: await Promise.all(outcomes), observed }
	} finally {
		for (const child of children) if (child.exitCode === null) child.kill('SIGKILL')
	}
}

/** The held child's source: `hold`, ready, the hold time, `release`. */
function heldScript(params: HeldChildParams): string {
	return `
		import { existsSync, writeFileSync } from 'node:fs'
		import { join } from 'node:path'
		const [number, folder, ...args] = process.argv.slice(1)
		${params.hold}
		writeFileSync(join(folder, '${HELD_READY_FILE}'), '')
		await new Promise((resolve) => setTimeout(resolve, ${params.holdMs}))
		${params.release}
	`
}

/**
 * Starts one child that holds something (a record lock) while the caller runs its verb in process: the caller awaits
 * `ready`, runs, then awaits `exited`. The child frees what it holds by itself after `holdMs`, so a caller that waits
 * synchronously on the hold is released without any message from the parent. Only the child it started is signalled.
 */
export function startHeldChild(params: HeldChildParams): HeldChild {
	const children: ChildProcess[] = []
	const deadline = Date.now() + TWO_WRITERS_BOUND_MS
	let ended = false
	const exited = startWriter({
		number: 0,
		folder: params.folder,
		source: heldScript(params),
		args: params.args,
		children,
	}).then((outcome) => {
		ended = true
		return outcome
	})
	const ready = waitUntil({
		done: () => existsSync(join(params.folder, HELD_READY_FILE)) || ended,
		deadline,
	})
	// a child alive past the bound is hung: killed by handle, so `exited` settles
	setTimeout(() => {
		for (const child of children) if (child.exitCode === null) child.kill('SIGKILL')
	}, TWO_WRITERS_BOUND_MS).unref()
	return {
		ready,
		exited,
		kill: function killChild() {
			for (const child of children) if (child.exitCode === null) child.kill('SIGKILL')
		},
	}
}

/**
 * Starts one child that only takes the run lock of `lockFolder` (the file `run.lock` there, taken straight through the
 * pid lock, never through the code under test) and keeps it until `release`; the verb under test then runs in process.
 */
export function holdRunLock(params: { lockFolder: string }): HeldRunLock {
	const folder = temporaryFolder('run-lock-held-')
	const lockPath = join(params.lockFolder, RUN_LOCK_FILE)
	const held = startHeldChild({
		folder,
		hold: HOLD_SCRIPT,
		release: RUN_LOCK_RELEASE_SCRIPT,
		holdMs: 0,
		args: [PID_LOCK_MODULE, lockPath],
	})
	return {
		ready: held.ready,
		holder: function holderOfLock() {
			return lockWriterOfText({ text: readFileSync(lockPath, 'utf8') })
		},
		release: function releaseLock() {
			writeFileSync(join(folder, RUN_LOCK_RELEASE_FILE), '')
			return held.exited
		},
		kill: held.kill,
	}
}

/** The end of the run-lock refusal, after the name of what is busy: written out, never read from the code under test. */
export function busyTailOf(params: { pid: number; started: string }): string {
	return `is busy: process ${params.pid} (started ${params.started}) is running a record verb on it; wait for it or stop it (kill ${params.pid}), then run this again`
}

/** The whole run-lock refusal for `name`. */
export function busyLineOf(params: { name: string; pid: number; started: string }): string {
	return `${params.name} ${busyTailOf(params)}`
}
