/**
 * `runStation` and a station's commands: a listed command runs without a person, an unlisted one and a protected
 * write are held with their reason, the hooks folder is read once before anything starts, and a print run is told
 * the shell is denied. The lines are written
 * out here, never read from the constants under test.
 */
import { symlinkSync } from 'node:fs'
import { join } from 'node:path'

import { permissionAnswersOf } from '../factory/runner/__tests__/chat-kit.ts'
import { RUN_BUDGET } from '../factory/runner/run-budget.constants.ts'
import { withPrintRun } from './__tests__/print-run-kit.ts'
import { withStationCase } from './__tests__/station-case.ts'

import { describe, expect, it } from 'vitest'

import type { StationRunRefusal } from '../factory/runner/station/station-run.types.ts'

const SESSION = 'session-claude'

const OPTIONS = [
	{ optionId: 'allow-once-id', name: 'Once', kind: 'allow_once' },
	{ optionId: 'reject-once-id', name: 'No', kind: 'reject_once' },
]

const END_TURN = { kind: 'result', stopReason: 'end_turn' } as const

/** A turn that asks one permission, then says it is done. */
function askingTurnOf(toolCall: { title: string; kind: string } & Record<string, unknown>) {
	return {
		steps: [
			{ kind: 'permission', options: OPTIONS, toolCall },
			{ kind: 'chunk', text: 'Done.' },
		],
		end: END_TURN,
	} as const
}

describe('runStation: a listed command -> answered by the rule, no held line', () => {
	it('a test-writer asking pwd -> allow_once, no question, the hooks folder read once for its worktree', async () => {
		const reads: string[] = []
		let worktree = ''
		await withStationCase({
			station: 'test-writer',
			step: 1,
			script: {
				turns: [
					askingTurnOf({
						kind: 'execute',
						title: 'Print the folder',
						rawInput: { command: 'pwd' },
					}),
				],
			},
			bounds: { stallMs: 5_000, budget: RUN_BUDGET },
			deps: ({ lot }) => {
				worktree = lot.worktree
				return {
					hooksFolderAt: (params) => {
						reads.push(params.worktree)
						return join(params.worktree, '.husky', '_')
					},
				}
			},
			check: async (run) => {
				await expect(run.running).resolves.toMatchObject({ result: { exit: 0 } })

				expect(permissionAnswersOf(run.fake)).toEqual([
					{ outcome: 'selected', optionId: 'allow-once-id' },
				])
				expect(run.lines.filter((line) => line.startsWith('?'))).toEqual([])
				expect(reads).toEqual([worktree])
			},
		})
	})
})

describe('runStation: a held request -> its line ends with why, when the rule says why', () => {
	it.each<{
		name: string
		toolCall(worktree: string): Parameters<typeof askingTurnOf>[0]
		shown: string
		position?: { station: string; step?: number; round?: number }
	}>([
		{
			name: 'an unlisted command -> not on this list',
			toolCall: () => ({
				kind: 'execute',
				title: 'Say done',
				rawInput: { command: 'echo done' },
			}),
			shown: "(execute): Say done, command: echo done [not on this station's list]",
		},
		{
			name: 'a write under the hooks folder -> a protected path',
			toolCall: (worktree) => ({
				kind: 'edit',
				title: 'Edit a hook',
				locations: [{ path: join(worktree, '.husky', '_', 'pre-commit') }],
			}),
			shown: "(edit): Edit a hook [a write to a path the station's commands load]",
		},
		{
			name: 'an extra input key',
			toolCall: () => ({
				kind: 'execute',
				title: 'Say done',
				rawInput: { command: 'pwd', timeout: 1 },
			}),
			shown: '(execute): Say done, command: pwd [the request carries more than a command]',
		},
		{
			name: 'a flag not listed',
			toolCall: () => ({ kind: 'execute', title: 'Say done', rawInput: { command: 'ls -R' } }),
			shown: '(execute): Say done, command: ls -R [a flag that is not listed]',
		},
		{
			name: 'a path outside',
			toolCall: () => ({ kind: 'execute', title: 'Say done', rawInput: { command: 'ls ../x' } }),
			shown: '(execute): Say done, command: ls ../x [a path outside the worktree]',
		},
		{
			name: 'too many operands',
			toolCall: () => ({ kind: 'execute', title: 'Say done', rawInput: { command: 'pwd x' } }),
			shown: '(execute): Say done, command: pwd x [too many operands]',
		},
		{
			name: 'a revision with a . segment',
			position: { station: 'reviewer', round: 1 },
			toolCall: () => ({
				kind: 'execute',
				title: 'Say done',
				rawInput: { command: 'git show ./x' },
			}),
			shown:
				'(execute): Say done, command: git show ./x [an operand that is not a plain revision or names a file]',
		},
		{
			name: 'a fetch request -> no reason, the line as before',
			toolCall: () => ({ kind: 'fetch', title: 'Fetch a page' }),
			shown: '(fetch): Fetch a page',
		},
	])('$name', async ({ toolCall, shown, position = { station: 'test-writer', step: 1 } }) => {
		await withStationCase({
			...position,
			bounds: { stallMs: 500, budget: RUN_BUDGET },
			script: (lot) => ({ turns: [askingTurnOf(toolCall(lot.worktree))] }),
			deps: () => ({
				hooksFolderAt: (params) => join(params.worktree, '.husky', '_'),
			}),
			check: async (run) => {
				await run.running

				const asked = run.lines.filter((line) => line.startsWith('?'))
				const request = /^\? runner: permission (\S+) held /.exec(asked[0] ?? '')?.[1] ?? ''
				expect(asked).toEqual([
					`? runner: permission ${request} held ${shown}: answer with dialecte runner answer ${SESSION} ${request} allow|reject`,
				])
			},
		})
	})
})

const UNREADABLE: string = 'hooks-folder-unreadable'

describe('runStation: a hooks folder that cannot be read -> refused before anything starts', () => {
	it.each<{
		name: string
		reader(worktree: string): string | StationRunRefusal
		lineOf(worktree: string): string
	}>([
		{
			name: 'a reader that refuses -> its refusal',
			reader: () => ({ refusal: UNREADABLE, line: 'a line' }) as StationRunRefusal,
			lineOf: () => 'a line',
		},
		{
			name: 'a dangling hooks link -> the folder has no real path',
			reader: (worktree) => {
				const hooks = join(worktree, 'hooks')
				symlinkSync(join(worktree, 'missing'), hooks)
				return hooks
			},
			lineOf: (worktree) =>
				`the hooks folder of the worktree ${worktree} could not be read: ${join(worktree, 'hooks')} has no real path`,
		},
	])('$name, nothing recorded and no agent started', async ({ reader, lineOf }) => {
		let worktree = ''
		await withStationCase({
			station: 'test-writer',
			step: 1,
			script: { turns: [{ steps: [], end: END_TURN }] },
			deps: ({ lot }) => {
				worktree = lot.worktree
				return { hooksFolderAt: (params) => reader(params.worktree) }
			},
			check: async (run) => {
				await expect(run.running).resolves.toEqual({
					refusal: 'hooks-folder-unreadable',
					line: lineOf(worktree),
				})

				expect(run.recorded()).toEqual([])
				expect(run.fake.received()).toEqual([])
			},
		})
	})
})

describe('runner run --fallback print: the prompt -> says the shell is denied, names no command', () => {
	it('a test-writer, the agent not on PATH -> the denied line on the standard input, no list', async () => {
		await withPrintRun({
			check: async (run) => {
				await run.said
				const logged = run.printLog().find((entry) => entry.kind === 'print')
				const input = logged?.kind === 'print' ? logged.stdin : ''

				expect(input).toContain('Shell commands are denied in this run: use your file tools.')
				expect(input).not.toContain('run without asking')
			},
		})
	})
})
