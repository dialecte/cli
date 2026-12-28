/**
 * What bounds a print run of `runner run`: an agent that cannot be bounded is refused before anything is recorded,
 * and the run of one that can is told its lot folder. Every line is written out here.
 */
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { withPrintRun } from './__tests__/print-run-kit.ts'
import { defaultRunnerDeps } from './runner-deps.ts'

import { describe, expect, it, vi } from 'vitest'

import type { RunnerDeps } from '../factory/runner/station/station-run.types.ts'
import type { PrintCase } from './__tests__/print-run-kit.types.ts'

function linesOf(text: string): string[] {
	return text.split('\n').filter((line) => line !== '')
}

/** The paths readable outside the worktree that the print run was told; none when its words hold no settings. */
function exemptPathsOf(run: PrintCase): string[] {
	const logged = run.printLog().find((entry) => entry.kind === 'print')
	const argv = logged?.kind === 'print' ? logged.argv : []
	const at = argv.indexOf('--settings')
	if (at === -1) return []
	const settings = JSON.parse(argv[at + 1] ?? '{}') as {
		permissions?: { blockReadsExemptPaths?: string[] }
	}
	return settings.permissions?.blockReadsExemptPaths ?? []
}

/** The cli's own reading of a lot, its brief answered at `brief` when given; `seen` gets each brief path answered. */
function primeOf(params: { brief?: string; seen?: string[] }): RunnerDeps['prime'] {
	const base = defaultRunnerDeps({ env: process.env, cwd: process.cwd(), out: () => undefined })
	return (call) => {
		const answer = base.prime({ ...call })
		if ('refusal' in answer) return answer
		const brief = params.brief ?? answer.files.brief
		params.seen?.push(brief)
		return { ...answer, files: { ...answer.files, brief } }
	}
}

describe('runner run --fallback print: an agent that cannot be bounded -> refused, nothing recorded', () => {
	it.each<{ name: string; printVersion: string; line: string }>([
		{
			name: 'a version under the floor -> named with the floor',
			printVersion: '2.1.312',
			line: `runner: refused: ${process.execPath} is version 2.1.312: the print form needs 2.1.347 or later, which can keep the file tools inside the worktree: a person has to update it`,
		},
		{
			name: 'no readable version -> said so',
			printVersion: 'unknown',
			line: `runner: refused: ${process.execPath} --version gave no version: the print form cannot tell whether its file tools can be bounded`,
		},
	])('$name', async ({ printVersion, line }) => {
		const fingerprintAt = vi.fn<RunnerDeps['fingerprintAt']>(() => new Map())
		await withPrintRun({
			printVersion,
			deps: { fingerprintAt },
			check: async (run) => {
				const said = await run.said

				expect(linesOf(said.stderr)).toEqual([line])
				expect(said.exitCode).toBe(2)
				expect(run.events()).toEqual([])
				expect(run.versionCalls()).toBe(1)
				expect(run.printLog()).toEqual([])
				expect(fingerprintAt).not.toHaveBeenCalled()
			},
		})
	})
})

describe('runner run --fallback print: an agent at the floor -> the run goes on, bounded', () => {
	it('the default version -> both blocks, and this lot folder readable outside', async () => {
		const briefs: string[] = []
		await withPrintRun({
			deps: { prime: primeOf({ seen: briefs }) },
			check: async (run) => {
				const said = await run.said
				const logged = run.printLog().find((entry) => entry.kind === 'print')
				const words = logged?.kind === 'print' ? logged.argv.join(' ') : ''
				const folder = dirname(briefs[0] ?? '')

				expect(said.exitCode).toBe(0)
				expect(run.versionFolders()).toEqual([run.worktree])
				expect(words).toContain('"blockReadsOutsideWorkingDirectories":true')
				expect(words).toContain('"blockWritesOutsideWorkingDirectories":true')
				expect(exemptPathsOf(run)).toEqual([...new Set([folder, realpathSync(folder)])])
			},
		})
	})

	it.each<{ name: string; asked: string; exempt: string[] }>([
		{
			name: 'a lot folder reached through a link -> the link path and the real one',
			asked: 'link',
			exempt: ['link', 'real'],
		},
		{ name: 'a lot folder with no link -> its path once', asked: 'real', exempt: ['real'] },
		{
			name: 'a lot folder whose real path cannot be found -> the given path only',
			asked: 'missing',
			exempt: ['missing'],
		},
	])('$name', async ({ asked, exempt }) => {
		const root = realpathSync(mkdtempSync(join(tmpdir(), 'dialecte-print-bound-')))
		mkdirSync(join(root, 'real'))
		symlinkSync(join(root, 'real'), join(root, 'link'))
		try {
			await withPrintRun({
				deps: { prime: primeOf({ brief: join(root, asked, 'brief.json') }) },
				check: async (run) => {
					const said = await run.said

					expect(said.exitCode).toBe(0)
					expect(exemptPathsOf(run)).toEqual(exempt.map((name) => join(root, name)))
				},
			})
		} finally {
			rmSync(root, { recursive: true, force: true })
		}
	})
})

describe('runner run on the agent -> the print command is never asked its version', () => {
	it('the agent answering -> the run on the agent, no version call, no print run', async () => {
		await withPrintRun({
			agent: {},
			flags: ['--fallback', 'print', '--json'],
			check: async (run) => {
				const said = await run.said

				expect(JSON.parse(said.stdout)).toMatchObject({ kind: 'run', via: 'acp' })
				expect(run.versionCalls()).toBe(0)
				expect(run.printLog()).toEqual([])
			},
		})
	})
})
