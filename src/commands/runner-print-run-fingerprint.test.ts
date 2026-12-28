/**
 * A print run that changes what git and npm load in its worktree ends `print-failed`, names what changed, never
 * its value, and says it once before the end is recorded. The child is a fake that makes the change while it runs.
 */
import { execFileSync } from 'node:child_process'
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { RUNNER_DEFINITION } from '../lib/command-map/definitions/runner.constants.ts'
import { readHooksFolder } from '../lib/git-hooks.ts'
import { RESULT_LINE, withPrintRun } from './__tests__/print-run-kit.ts'
import { runnerFaultsOf } from './__tests__/runner-verb-case.ts'
import { pickOf, startAndEndOf } from './__tests__/station-case.ts'
import { defaultRunnerDeps } from './runner-deps.ts'

import { describe, expect, it, vi } from 'vitest'

import type {
	RunChild,
	RunnerDeps,
	StationRunRefusal,
	StationRunRefusalId,
} from '../factory/runner/station/station-run.types.ts'

type FingerprintDep = {
	fingerprintAt?(params: { worktree: string }): ReadonlyMap<string, string> | StationRunRefusal
}

type Change = (cwd: string) => void

const FLAGS = ['--fallback', 'print']
const MONITOR = 'dialecte-no-such-monitor'
const ERROR_LINE = JSON.stringify({ type: 'result', is_error: true, result: 'no' })
const AFTER = '; nothing was undone, look before the next git or npm command'
const FSMONITOR_DETAIL = `changed during the run: git setting core.fsmonitor${AFTER}`
const HOOK_DETAIL = `changed during the run: hook pre-commit${AFTER}`
const NPM_DETAIL = `changed during the run: .npmrc${AFTER}`

function setMonitor(cwd: string): void {
	execFileSync('git', ['-C', cwd, 'config', 'core.fsmonitor', MONITOR])
}

function writeHook(cwd: string): void {
	const { folder } = readHooksFolder(cwd)
	mkdirSync(folder, { recursive: true })
	writeFileSync(join(folder, 'pre-commit'), '#!/bin/sh\n')
}

function writeNpmSettings(cwd: string): void {
	writeFileSync(join(cwd, '.npmrc'), 'ignore-scripts=false\n')
}

function writeSource(cwd: string): void {
	mkdirSync(join(cwd, 'src'), { recursive: true })
	writeFileSync(join(cwd, 'src', 'made-by-the-run.test.ts'), 'export const made = 1\n')
}

function breakConfig(cwd: string): void {
	const common = execFileSync('git', ['-C', cwd, 'rev-parse', '--git-common-dir'], {
		encoding: 'utf8',
	}).trim()
	appendFileSync(join(common.startsWith('/') ? common : join(cwd, common), 'config'), '[broken\n')
}

/** A child that makes `change` in its working folder while it runs, then answers as told. */
function changingChildOf(params: {
	change: Change
	output?: string
	exitCode?: number
	stalled?: boolean
	/** Run after the change, while the child still runs. */
	meanwhile?(): void
}): RunChild {
	return async ({ cwd }) => {
		params.change(cwd)
		params.meanwhile?.()
		return {
			exitCode: params.exitCode ?? 0,
			output: params.output ?? `${RESULT_LINE}\n`,
			...(params.stalled && { stalled: { report: 'silent' } }),
		}
	}
}

/** The lines written so far to a stream the verb's run captures, that say a change or a reading that failed. */
function changeLinesOf(stream: 'stdout' | 'stderr'): string[] {
	return vi
		.mocked(process[stream].write)
		.mock.calls.flatMap(([chunk]) => String(chunk).split('\n'))
		.filter((line) => /^runner: (changed during the run|what git and npm load)/.test(line))
}

/** The real `station` dep, noting at each `end` call what was said by then. */
function watchedStationOf(params: {
	atEnd: string[][]
	stream?: 'stdout' | 'stderr'
}): RunnerDeps['station'] {
	const { station } = defaultRunnerDeps({
		env: process.env,
		cwd: process.cwd(),
		out: () => undefined,
	})
	return (call) => {
		if (call.words[1] === 'end') params.atEnd.push(changeLinesOf(params.stream ?? 'stdout'))
		return station(call)
	}
}

function linesEqualTo(params: { text: string; line: string }): number {
	return params.text.split('\n').filter((line) => line === params.line).length
}

describe('runner run --fallback print: the run changed what git and npm load -> print-failed, said first', () => {
	it.each<{
		name: string
		station?: string
		child: Parameters<typeof changingChildOf>[0]
		detail: string
	}>([
		{
			name: 'a good result line and a git setting set',
			child: { change: setMonitor },
			detail: FSMONITOR_DETAIL,
		},
		{
			name: 'a stalled child and a new hook',
			child: { change: writeHook, output: '', stalled: true },
			detail: HOOK_DETAIL,
		},
		{
			name: 'an error result line and a new .npmrc',
			// the implementer may write it, so the lot records the end
			station: 'implementer',
			child: { change: writeNpmSettings, output: `${ERROR_LINE}\n`, exitCode: 1 },
			detail: NPM_DETAIL,
		},
	])('$name -> exit 15, verdict failed, the change named', async ({ station, child, detail }) => {
		const atEnd: string[][] = []
		await withPrintRun({
			station,
			flags: FLAGS,
			deps: { station: watchedStationOf({ atEnd }), runChild: changingChildOf(child) },
			check: async (run) => {
				const said = await run.said
				const { end } = startAndEndOf(run.events())

				expect(atEnd).toEqual([[`runner: ${detail}`]])
				expect(pickOf({ event: end, keys: ['exit', 'verdict'] })).toEqual({
					exit: 15,
					verdict: 'failed',
				})
				expect(said.exitCode).toBe(1)
				expect(linesEqualTo({ text: said.stdout, line: `runner: ${detail}` })).toBe(1)
				expect(said.stdout).toContain(`ended failed, exit 15 (print-failed: ${detail})`)
				expect(said.stdout).not.toContain(MONITOR)
			},
		})
	})

	it('a git setting set -> it is still set after the run, nothing undone', async () => {
		await withPrintRun({
			flags: FLAGS,
			deps: { runChild: changingChildOf({ change: setMonitor }) },
			check: async (run) => {
				const said = await run.said
				const value = execFileSync('git', ['-C', run.worktree, 'config', 'core.fsmonitor'], {
					encoding: 'utf8',
				})

				expect({ exitCode: said.exitCode, value }).toEqual({ exitCode: 1, value: `${MONITOR}\n` })
			},
		})
	})

	it('a good result line and a source file written -> exit 0, no change said', async () => {
		await withPrintRun({
			flags: FLAGS,
			deps: { runChild: changingChildOf({ change: writeSource }) },
			check: async (run) => {
				const said = await run.said
				const { end } = startAndEndOf(run.events())

				expect(said.exitCode).toBe(0)
				expect(pickOf({ event: end, keys: ['exit'] })).toEqual({ exit: 0 })
				expect(said.stdout).not.toContain('changed during the run')
			},
		})
	})

	it('--json with a change -> one object valid against the schema, its outcome detail naming it', async () => {
		const atEnd: string[][] = []
		await withPrintRun({
			flags: [...FLAGS, '--json'],
			deps: {
				station: watchedStationOf({ atEnd, stream: 'stderr' }),
				runChild: changingChildOf({ change: setMonitor }),
			},
			check: async (run) => {
				const said = await run.said

				expect(runnerFaultsOf(said.stdout)).toEqual([])
				expect(JSON.parse(said.stdout)).toMatchObject({
					outcome: { kind: 'print-failed', detail: FSMONITOR_DETAIL },
					exit: 15,
				})
				expect(atEnd).toEqual([[`runner: ${FSMONITOR_DETAIL}`]])
				expect(linesEqualTo({ text: said.stderr, line: `runner: ${FSMONITOR_DETAIL}` })).toBe(1)
			},
		})
	})
})

describe('runner run --fallback print: a run cut short after a change -> its own outcome, the change said first', () => {
	it('interrupted while the child runs -> one end, exit 12', async () => {
		let hook: (() => void) | undefined
		const atEnd: string[][] = []
		await withPrintRun({
			flags: FLAGS,
			deps: {
				station: watchedStationOf({ atEnd }),
				onInterrupt: (registered) => {
					hook = registered
					return () => undefined
				},
				runChild: changingChildOf({ change: writeHook, meanwhile: () => hook?.() }),
			},
			check: async (run) => {
				const said = await run.said
				const ends = run.events().filter((event) => event.kind === 'station.end')

				expect(atEnd).toEqual([[`runner: ${HOOK_DETAIL}`]])
				expect(ends.map((event) => pickOf({ event, keys: ['exit'] }))).toEqual([{ exit: 12 }])
				expect(linesEqualTo({ text: said.stdout, line: `runner: ${HOOK_DETAIL}` })).toBe(1)
			},
		})
	})

	it('interrupted, the hook never run -> exit 12', async () => {
		let interrupted = false
		const atEnd: string[][] = []
		await withPrintRun({
			flags: FLAGS,
			deps: {
				station: watchedStationOf({ atEnd }),
				interrupted: () => interrupted,
				runChild: changingChildOf({
					change: writeHook,
					meanwhile: () => {
						interrupted = true
					},
				}),
			},
			check: async (run) => {
				await run.said
				const { end } = startAndEndOf(run.events())

				expect(atEnd).toEqual([[`runner: ${HOOK_DETAIL}`]])
				expect(pickOf({ event: end, keys: ['exit'] })).toEqual({ exit: 12 })
			},
		})
	})

	it('the child thrown out -> the error rethrown, exit 15', async () => {
		const atEnd: string[][] = []
		await withPrintRun({
			flags: FLAGS,
			deps: {
				station: watchedStationOf({ atEnd }),
				runChild: changingChildOf({
					change: writeHook,
					meanwhile: () => {
						throw new Error('the child broke')
					},
				}),
			},
			check: async (run) => {
				await expect(run.said).rejects.toThrow('the child broke')
				const { end } = startAndEndOf(run.events())

				expect(atEnd).toEqual([[`runner: ${HOOK_DETAIL}`]])
				expect(pickOf({ event: end, keys: ['exit', 'verdict'] })).toEqual({
					exit: 15,
					verdict: 'failed',
				})
			},
		})
	})
})

describe('runner run: what git and npm load cannot be read, or is not asked for', () => {
	it('unreadable before the run -> exit 2 fingerprint-unreadable, nothing recorded, no print command', async () => {
		const id: string = 'fingerprint-unreadable'
		const line = 'what git and npm load in the worktree /work/a could not be read: broken'
		const runChild = vi.fn<RunChild>(async () => ({ exitCode: 0, output: `${RESULT_LINE}\n` }))
		const deps: Partial<RunnerDeps> & FingerprintDep = {
			fingerprintAt: () => ({ refusal: id as StationRunRefusalId, line }),
			runChild,
		}
		await withPrintRun({
			flags: [...FLAGS, '--json'],
			deps,
			check: async (run) => {
				const said = await run.said

				expect({ exitCode: said.exitCode, stdout: said.stdout }).toEqual({
					exitCode: 2,
					stdout: '',
				})
				expect(JSON.parse(said.stderr)).toMatchObject({ kind: 'refusal', refusal: id, line })
				expect(startAndEndOf(run.events())).toEqual({ start: undefined, end: undefined })
				expect(runChild).not.toHaveBeenCalled()
			},
		})
	})

	it("the config broken during the run -> exit 15, git's words and to look first", async () => {
		await withPrintRun({
			flags: FLAGS,
			deps: { runChild: changingChildOf({ change: breakConfig }) },
			check: async (run) => {
				const said = await run.said
				const prefix = `runner: what git and npm load in the worktree ${run.worktree} could not be read: `
				const readingLines = said.stdout.split('\n').filter((line) => line.startsWith(prefix))

				expect(readingLines).toEqual([
					expect.stringMatching(/config.*; look before the next git or npm command$/),
				])
				expect(said.stdout).toContain(
					`exit 15 (print-failed: what git and npm load in the worktree ${run.worktree} could not be read: `,
				)
				// the lot cannot read git's config either: its refusal of the end follows the ended line
				expect(said.stderr).toContain('cannot end: the state it hands over cannot be read')
				expect(said.exitCode).toBe(1)
			},
		})
	})

	it('a run on the agent -> the fingerprint is never read', async () => {
		const fingerprintAt = vi.fn(() => new Map<string, string>())
		const deps: Partial<RunnerDeps> & FingerprintDep = { fingerprintAt }
		await withPrintRun({
			agent: {},
			flags: [...FLAGS, '--json'],
			deps,
			check: async (run) => {
				const said = await run.said

				expect(JSON.parse(said.stdout)).toMatchObject({ kind: 'run', via: 'acp' })
				expect(fingerprintAt).not.toHaveBeenCalled()
			},
		})
	})
})

describe('RUNNER_DEFINITION: the notes on a changed program and on held requests', () => {
	const printNote =
		"run --fallback print - when the agent is missing or refuses at start, runs a non-judging station in the agent's print form: shell commands denied, files read in the worktree and the lot folder only, written in the worktree only, an agent too old to keep to that refused, no relay, start and end recorded without the attestation; a run that changed a hook, .npmrc or a git setting ends failed and names it"
	const answerNote =
		"answer - of the requests the agent sends, those the station's rule does not answer are held for a person; reads and searches inside the worktree, and loading a skill, are not asked for; 15 minutes with no event, a held request included, ends the station as stalled"

	it.each([
		{ name: 'the print note -> a changed run ends failed and is named', note: printNote },
		{ name: 'the answer note -> only what the rule does not answer is held', note: answerNote },
	])('$name', ({ note }) => {
		expect(RUNNER_DEFINITION.entry.notes).toContain(note)
	})

	it('doc/commands/runner.md -> both notes', () => {
		const path = resolve(import.meta.dirname, '../../doc/commands/runner.md')
		// the page wraps its notes: compared with every run of blanks as one space
		const page = readFileSync(path, 'utf8').replace(/\s+/gu, ' ')

		expect([printNote, answerNote].filter((note) => !page.includes(note))).toEqual([])
		expect(RUNNER_DEFINITION.entry.notes).toEqual(expect.arrayContaining([printNote, answerNote]))
	})
})
