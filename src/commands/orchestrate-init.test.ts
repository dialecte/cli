import { spawn } from 'node:child_process'
import {
	existsSync,
	mkdirSync,
	readFileSync,
	realpathSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import { git, initializeRepository, temporaryFolder } from '../../test/scratch-repository.ts'
import { faultLinesOf, schemaFaultsOf } from '../factory/json-schema/schema-faults.ts'
import { orchestratorPaths } from '../lib/orchestrator/orchestrator-paths.ts'
import stateSchema from '../lib/orchestrator/orchestrator-state.schema.json' with { type: 'json' }
import { renderOrchestratorState } from '../lib/orchestrator/render-orchestrator-state.ts'
import { processStartTime } from '../lib/process-start-time.ts'
import { runOrchestrate } from './orchestrate.ts'

import { describe, expect, it, onTestFinished } from 'vitest'

import type { OrchestratorState } from '../factory/json-schema/generated/orchestrator-state.schema.generated.ts'
import type { JsonSchema } from '../factory/json-schema/json-schema.types.ts'

const NOW = new Date('2026-12-26T12:34:56.000Z')
const FOLDER_READ = 'EISDIR: illegal operation on a directory, read'
const ANSWER_SCHEMA = join(import.meta.dirname, 'orchestrate-lanes.schema.json')

type Case = ReturnType<typeof workspaceCase>

function folder(...segments: string[]): string {
	const path = join(...segments)
	mkdirSync(path, { recursive: true })
	return path
}

/** `ws` beside its home and state home, holding the named repositories. */
function workspaceCase(params: { repositories: readonly string[] }) {
	const root = realpathSync(temporaryFolder('dialecte-orchestrate-init-'))
	const workspace = folder(root, 'ws')
	for (const name of params.repositories) initializeRepository({ root: join(workspace, name) })
	const environment = { XDG_STATE_HOME: join(root, 'state-home') }
	const home = folder(root, 'home')
	const paths = orchestratorPaths({ workspace, environment, home })
	return { root, workspace, environment, home, paths, lock: join(paths.folder, 'state.lock') }
}

function init(params: {
	stored: Case
	argv?: readonly string[]
	cwd?: string
	lockWaitMs?: number
}) {
	const { stored } = params
	return runOrchestrate({
		cwd: params.cwd ?? stored.workspace,
		argv: ['init', ...(params.argv ?? [])],
		environment: stored.environment,
		home: stored.home,
		now: NOW,
		lockWaitMs: params.lockWaitMs,
	})
}

function laneOf(repository: string) {
	return {
		name: repository,
		repos: [repository],
		holds: [],
		owns: [],
		mode: 'running' as const,
		plan: '',
		queue: [],
	}
}

function stateOf(params: { stored: Case; repositories: readonly string[] }): OrchestratorState {
	return {
		schema: 1,
		workspace: params.stored.paths.workspace,
		updatedAt: NOW.toISOString(),
		lanes: params.repositories.map(laneOf),
		lots: [],
		runs: [],
		runners: [],
		held: [],
		waitingOnYou: [],
		prs: [],
		next: [],
		seen: [],
	}
}

function textIfPresent(path: string): string | undefined {
	return existsSync(path) ? readFileSync(path, 'utf8') : undefined
}

function answerSchemaFaults(value: unknown): string[] {
	if (!existsSync(ANSWER_SCHEMA)) return ['$: schema missing']
	const answer = JSON.parse(readFileSync(ANSWER_SCHEMA, 'utf8')) as JsonSchema
	const schemas = {
		'orchestrate-lanes.schema.json': answer,
		'orchestrator-state.schema.json': stateSchema as unknown as JsonSchema,
	}
	return faultLinesOf({ faults: schemaFaultsOf({ value, schema: answer, schemas }) })
}

function parsed(text: string): unknown {
	try {
		return JSON.parse(text)
	} catch {
		return text
	}
}

type Listing = { argv: readonly string[]; cwd: string; repositories: readonly string[] }

describe('orchestrate init, the lanes it writes', function initWrites() {
	const CASES: Record<string, () => Listing & { stored: Case }> = {
		'direct child checkouts -> one lane each, sorted; no worktree, plain folder or deeper one':
			function directChildren() {
				const stored = workspaceCase({ repositories: ['zeta', 'alpha', 'group/deep'] })
				const { workspace } = stored
				git({
					root: join(workspace, 'zeta'),
					args: ['worktree', 'add', '-q', '--detach', join(workspace, 'linked')],
				})
				folder(workspace, 'notes')
				return { stored, argv: [], cwd: workspace, repositories: ['alpha', 'zeta'] }
			},
		'from a repository subfolder -> the workspace inferred': function fromSubfolder() {
			const stored = workspaceCase({ repositories: ['cli', 'core'] })
			const cwd = folder(stored.workspace, 'cli', 'src')
			return { stored, argv: [], cwd, repositories: ['cli', 'core'] }
		},
		'--workspace naming a repository -> itself as `.` and its child checkouts':
			function rootRepository() {
				const stored = workspaceCase({ repositories: ['.', 'child'] })
				const argv = ['--workspace', stored.workspace]
				return { stored, argv, cwd: stored.root, repositories: ['.', 'child'] }
			},
		'--repo from a subfolder, a worktree and a nested one -> exactly those, sorted and unique':
			function namedRepositories() {
				const stored = workspaceCase({ repositories: ['.', 'cli', 'core', 'extra', 'group/deep'] })
				const { workspace, root } = stored
				const linked = join(root, 'linked')
				git({
					root: join(workspace, 'core'),
					args: ['worktree', 'add', '-q', '--detach', linked],
				})
				const cwd = folder(workspace, 'cli', 'src')
				const argv = ['--repo', join(workspace, 'group', 'deep'), '--repo', linked]
				return {
					stored,
					argv: [...argv, '--repo', '.', '--repo', '..', '--repo', workspace],
					cwd,
					repositories: ['.', 'cli', 'core', 'group/deep'],
				}
			},
	}

	it.each(Object.entries(CASES))('%s', function checksWrite(_title, layout) {
		const { stored, argv, cwd, repositories } = layout()

		const result = init({ stored, argv: [...argv, '--json'], cwd })

		const state = stateOf({ stored, repositories })
		const document = parsed(result.output)
		expect({
			exitCode: result.exitCode,
			document,
			faults: answerSchemaFaults(document),
			state: parsed(textIfPresent(stored.paths.state) ?? 'missing'),
			render: textIfPresent(stored.paths.render),
			locked: existsSync(stored.lock),
		}).toEqual({
			exitCode: 0,
			document: {
				schema: 1,
				workspace: stored.paths.workspace,
				written: true,
				lanes: repositories.map((name) => ({ name, repos: [name], session: null })),
			},
			faults: [],
			state,
			render: renderOrchestratorState({ state, records: [] }),
			locked: false,
		})
	})

	it('text -> the workspace, then one line per lane', function textAnswer() {
		const stored = workspaceCase({ repositories: ['cli', 'core'] })

		expect(init({ stored })).toEqual({
			exitCode: 0,
			output: `workspace ${stored.workspace}\ncli: no session; repos cli\ncore: no session; repos core`,
		})
	})
})

type Refusal = {
	stored: Case
	argv?: readonly string[]
	cwd?: string
	exitCode: number
	message: string
}

/** A refusal in text and JSON, the state files as before and no lock left. */
function expectRefused(refusal: Refusal): void {
	const { stored, argv = [], cwd, exitCode, message } = refusal
	function files() {
		return [stored.paths.state, stored.paths.render].map(textIfPresent)
	}
	const before = files()

	const text = init({ stored, argv, cwd })
	const json = init({ stored, argv: [...argv, '--json'], cwd })

	expect({ text, json, after: files(), locked: existsSync(stored.lock) }).toEqual({
		text: { exitCode, output: message },
		json: { exitCode, output: JSON.stringify({ error: message, next: null }) },
		after: before,
		locked: false,
	})
}

function cannotInfer(params: { stored: Case; cwd: string }): Refusal {
	const message = `cannot infer the workspace from ${params.cwd}: name it with --workspace <path>`
	return { ...params, exitCode: 2, message }
}

function notACheckout(params: { stored: Case; value: string; path: string }): Refusal {
	const { stored, value, path } = params
	const message = `--repo ${value}: ${path} is in no repository checkout inside the workspace ${stored.workspace}`
	return { stored, argv: ['--repo', value], exitCode: 2, message }
}

/** A valid state of no lane stored for a fresh workspace, naming its own root or the one given. */
function storedState(params: { root?: string }): Case {
	const stored = workspaceCase({ repositories: ['cli'] })
	folder(stored.paths.folder)
	const state = stateOf({ stored, repositories: [] })
	const workspace = { ...state.workspace, root: params.root ?? state.workspace.root }
	writeFileSync(stored.paths.state, JSON.stringify({ ...state, workspace }))
	return stored
}

describe('orchestrate init, refused with nothing written', function initRefused() {
	const CASES: Record<string, () => Refusal> = {
		'nothing to infer -> --workspace named': function nothing() {
			const stored = workspaceCase({ repositories: [] })
			return cannotInfer({ stored, cwd: folder(stored.root, 'plain') })
		},
		'the inferred folder would be home -> --workspace named, not the current folder':
			function inHome() {
				const stored = workspaceCase({ repositories: [] })
				const cwd = initializeRepository({ root: join(stored.home, 'repo') })
				return cannotInfer({ stored, cwd })
			},
		'--repo without an inferable workspace -> --workspace named': function repoNoWorkspace() {
			const stored = workspaceCase({ repositories: ['cli'] })
			const cwd = folder(stored.root, 'plain')
			return {
				...cannotInfer({ stored, cwd }),
				argv: ['--repo', join(stored.workspace, 'cli')],
			}
		},
		'--repo naming a plain folder -> refused with its value and path': function plainFolder() {
			const stored = workspaceCase({ repositories: ['cli'] })
			const path = folder(stored.workspace, 'notes')
			return notACheckout({ stored, value: 'notes', path })
		},
		'--repo naming a checkout outside the workspace -> refused': function outside() {
			const stored = workspaceCase({ repositories: ['cli'] })
			const path = initializeRepository({ root: join(stored.root, 'other') })
			return notACheckout({ stored, value: path, path })
		},
		'--repo naming a submodule -> refused': function submodule() {
			const stored = workspaceCase({ repositories: ['cli'] })
			const source = initializeRepository({ root: join(stored.root, 'source') })
			git({
				root: join(stored.workspace, 'cli'),
				args: ['-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', source, 'lib'],
			})
			const path = join(stored.workspace, 'cli', 'lib')
			return notACheckout({ stored, value: 'cli/lib', path })
		},
		'a good --repo before a bad one -> the bad one refused, no lane written': function mixed() {
			const stored = workspaceCase({ repositories: ['cli'] })
			const refusal = notACheckout({ stored, value: 'gone', path: join(stored.workspace, 'gone') })
			return { ...refusal, argv: ['--repo', 'cli', '--repo', 'gone'] }
		},
		'a workspace with no checkout -> --repo named': function noRepository() {
			const stored = workspaceCase({ repositories: [] })
			folder(stored.workspace, 'notes')
			const message = `no repository checkout in ${stored.workspace}: name them with --repo <path>`
			return { stored, argv: ['--workspace', '.'], exitCode: 2, message }
		},
		'a missing --workspace -> the paths refusal, no usage line': function missingWorkspace() {
			const stored = workspaceCase({ repositories: [] })
			const message = `workspace must be a directory: ${join(stored.workspace, 'gone')}`
			return { stored, argv: ['--workspace', 'gone'], exitCode: 2, message }
		},
		'a state is there -> its own text, not a write failure': function stateThere() {
			const stored = storedState({})
			const message = `orchestrator state already exists for ${stored.paths.workspace.key}; init writes only a missing one`
			return { stored, exitCode: 1, message }
		},
		'a state of another workspace root -> the loader message': function otherRoot() {
			const stored = storedState({ root: '/elsewhere' })
			const message = `state.workspace.root must equal selected workspace root ${stored.workspace}`
			return { stored, exitCode: 1, message }
		},
		'a damaged state -> the loader message': function damaged() {
			const stored = workspaceCase({ repositories: ['cli'] })
			folder(stored.paths.folder)
			writeFileSync(stored.paths.state, '{')
			return { stored, exitCode: 1, message: 'state.json: invalid JSON' }
		},
	}

	it.each(Object.entries(CASES))('%s', function checksRefusal(_title, layout) {
		expectRefused(layout())
	})
})

/** A write failing on a folder standing where a file of the state folder is read. */
function folderInTheWay(name: string): Refusal {
	const stored = workspaceCase({ repositories: ['cli'] })
	folder(stored.paths.folder, name)
	const message = `cannot write the orchestrator state: ${FOLDER_READ}`
	return { stored, exitCode: 1, message }
}

describe('orchestrate init, the state lock and a failed write', function initLock() {
	const CASES: Record<string, () => void> = {
		'a lock held by a live process past the wait -> its pid named, nothing written, the lock kept':
			function heldLock() {
				const stored = workspaceCase({ repositories: ['cli'] })
				const holder = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'])
				onTestFinished(function stopHolder() {
					holder.kill()
				})
				const pid = holder.pid as number
				const lockText = `${pid}\n${processStartTime(pid) ?? ''}\n`
				folder(stored.paths.folder)
				writeFileSync(stored.lock, lockText)
				const message = `the orchestrator state is being written by process ${pid}; run it again`

				const text = init({ stored, lockWaitMs: 0 })
				const json = init({ stored, argv: ['--json'], lockWaitMs: 0 })

				expect({
					text,
					json,
					state: existsSync(stored.paths.state),
					lock: textIfPresent(stored.lock),
				}).toEqual({
					text: { exitCode: 1, output: message },
					json: { exitCode: 1, output: JSON.stringify({ error: message, next: null }) },
					state: false,
					lock: lockText,
				})
			},
		'log.jsonl a folder -> the write failure named, the lock released': function logFolder() {
			expectRefused(folderInTheWay('log.jsonl'))
		},
		'state.lock a folder -> the failure on the way to the lock named': function lockFolder() {
			const refusal = folderInTheWay('state.lock')
			const { stored, message } = refusal

			expect({ text: init({ stored }), state: existsSync(stored.paths.state) }).toEqual({
				text: { exitCode: 1, output: message },
				state: false,
			})
		},
		'STATE.md a link -> the failure reported though state.json was replaced': function linked() {
			const stored = workspaceCase({ repositories: ['cli'] })
			folder(stored.paths.folder)
			writeFileSync(join(stored.root, 'target'), 'kept')
			symlinkSync(join(stored.root, 'target'), stored.paths.render)

			const result = init({ stored })

			expect({
				exitCode: result.exitCode,
				named: result.output.startsWith('cannot write the orchestrator state: '),
				state: existsSync(stored.paths.state),
				target: textIfPresent(join(stored.root, 'target')),
				locked: existsSync(stored.lock),
			}).toEqual({ exitCode: 1, named: true, state: true, target: 'kept', locked: false })
		},
	}

	it.each(Object.entries(CASES))('%s', function runsCase(_title, run) {
		run()
	})
})
