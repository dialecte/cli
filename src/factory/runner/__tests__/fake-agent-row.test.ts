/**
 * The fake agent's cleanup: `killQuietly` ignores a pid already gone and raises any other error; `dispose` removes
 * the folder whatever a kill did, and raises that error after.
 */
import { spawn } from 'node:child_process'
import { appendFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

import { isProcessAlive } from '../../../lib/process-alive.ts'
import { eventually } from './chat-kit.ts'
import { fakeAgentOf, killQuietly } from './fake-agent-row.ts'
import { LIFECYCLE_SCRIPT } from './lifecycle-kit.ts'

import { describe, expect, it } from 'vitest'

type CleanupRow = { run: () => Promise<unknown>; expected: unknown }

/** What calling `action` raised: its error code, or undefined when it returned. */
function raisedCodeOf(action: () => void): string | undefined {
	try {
		action()
		return undefined
	} catch (error) {
		return (error as NodeJS.ErrnoException).code
	}
}

/** Spawns `node -e source`, and returns its pid and a promise of its end. */
function spawnedOf(params: { source: string; detached: boolean }) {
	const child = spawn(process.execPath, ['-e', params.source], {
		detached: params.detached,
		stdio: 'ignore',
	})
	const ended = new Promise<void>((resolve) => child.once('exit', () => resolve()))
	if (params.detached) child.unref()
	return { pid: child.pid as number, ended }
}

/** True when this user may not signal pid 1 (so that signalling it fails with EPERM). */
function initIsForbidden(): boolean {
	return (
		raisedCodeOf(function signalInit() {
			process.kill(1, 0)
		}) === 'EPERM'
	)
}

/** Kills what a case left behind, whatever the case's assertions did. */
function killIfAlive(pid: number | undefined): void {
	if (pid !== undefined) killQuietly({ pid })
}

/** A fake agent whose log records `pid` as one of its children. */
function fakeWithChildOf(pid: number) {
	const fake = fakeAgentOf({ script: LIFECYCLE_SCRIPT })
	appendFileSync(join(fake.folder, 'log.jsonl'), `${JSON.stringify({ kind: 'child', pid })}\n`)
	return fake
}

async function killOfEndedPid(): Promise<unknown> {
	const { pid, ended } = spawnedOf({ source: '', detached: true })
	await ended
	return {
		raised: raisedCodeOf(function kill() {
			killQuietly({ pid })
		}),
	}
}

async function killOfLiveChild(): Promise<unknown> {
	const { pid } = spawnedOf({ source: 'setInterval(()=>{},1000)', detached: true })
	try {
		const raised = raisedCodeOf(function kill() {
			killQuietly({ pid })
		})
		const gone = await eventually({
			check: function isGone() {
				return !isProcessAlive(pid)
			},
		})
		return { raised, gone }
	} finally {
		killIfAlive(pid)
	}
}

async function killOfInit(): Promise<unknown> {
	return {
		raised: raisedCodeOf(function kill() {
			killQuietly({ pid: 1 })
		}),
	}
}

async function disposeWithEndedChild(): Promise<unknown> {
	const { pid, ended } = spawnedOf({ source: '', detached: true })
	await ended
	const fake = fakeWithChildOf(pid)
	const raised = raisedCodeOf(function dispose() {
		fake.dispose()
	})
	return { raised, folderExists: existsSync(fake.folder) }
}

async function disposeWithInitChild(): Promise<unknown> {
	const fake = fakeWithChildOf(1)
	const raised = raisedCodeOf(function dispose() {
		fake.dispose()
	})
	return { raised, folderExists: existsSync(fake.folder) }
}

async function disposeWithInitThenLiveChild(): Promise<unknown> {
	const { pid } = spawnedOf({ source: 'setInterval(()=>{},1000)', detached: true })
	try {
		const fake = fakeWithChildOf(1)
		appendFileSync(join(fake.folder, 'log.jsonl'), `${JSON.stringify({ kind: 'child', pid })}\n`)
		const raised = raisedCodeOf(function dispose() {
			fake.dispose()
		})
		const childGone = await eventually({
			check: function isGone() {
				return !isProcessAlive(pid)
			},
		})
		return { raised, folderExists: existsSync(fake.folder), childGone }
	} finally {
		killIfAlive(pid)
	}
}

const FORBIDDEN_ROWS: Record<string, CleanupRow> = initIsForbidden()
	? {
			'K-2: a pid the caller may not signal (pid 1, EPERM) -> killQuietly rethrows that error': {
				run: killOfInit,
				expected: { raised: 'EPERM' },
			},
			'K-5: dispose with a recorded pid the user may not signal (pid 1) -> raises that error after the folder is removed':
				{
					run: disposeWithInitChild,
					expected: { raised: 'EPERM', folderExists: false },
				},
			'K-6b: dispose with a pid the user may not signal (pid 1) before a live child -> the child is still killed, the folder is removed, the error is raised':
				{
					run: disposeWithInitThenLiveChild,
					expected: { raised: 'EPERM', folderExists: false, childGone: true },
				},
		}
	: {}

const CLEANUP_ROWS: Record<string, CleanupRow> = {
	'K-1: a pid whose process already ended -> killQuietly does not throw': {
		run: killOfEndedPid,
		expected: { raised: undefined },
	},
	'K-3: a live detached child -> killQuietly ends it': {
		run: killOfLiveChild,
		expected: { raised: undefined, gone: true },
	},
	'K-4: dispose with a recorded pid already gone -> does not throw and removes the folder (guard)':
		{
			run: disposeWithEndedChild,
			expected: { raised: undefined, folderExists: false },
		},
	...FORBIDDEN_ROWS,
}

describe('fake agent cleanup', () => {
	it.each(Object.entries(CLEANUP_ROWS))('%s', async function rowCase(_name, row) {
		const result = await row.run()
		expect(result).toEqual(row.expected)
	})
})
