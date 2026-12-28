/** The fake agent of a world, started and driven by the runner's own seam with the shipped row. */
import {
	accessSync,
	chmodSync,
	constants,
	readFileSync,
	realpathSync,
	writeFileSync,
} from 'node:fs'
import { delimiter, join, sep } from 'node:path'

import { openOf } from '../../../src/factory/runner/__tests__/lifecycle-kit.ts'
import { PINNED_AGENTS } from '../../../src/factory/runner/pinned-agents.constants.ts'
import { startAgent } from '../../../src/factory/runner/start-agent.ts'
import { temporaryFolder } from '../../scratch-repository.ts'
import { installFakeAgent } from './fake-agent.ts'

import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'

import type { PinnedAgent, RunnerSession } from '../../../src/factory/runner/runner.types.ts'
import type { FakeWorldAgent } from './fake-agent.types.ts'

/** The bound of a case that starts the agent once or twice: against a hang, never a measure of speed. */
const AGENT_CASE_TIMEOUT = 60_000

const SHIPPED_ROW = PINNED_AGENTS[0] as PinnedAgent

/**
 * A fake agent installed and first on the PATH. Behind it stands a stand-in for the machine's own command, and the
 * case fails before anything is started unless the command resolves to the installed one: no real agent is reached.
 */
async function installedAgent(): Promise<FakeWorldAgent> {
	const machine = temporaryFolder('dialecte-machine-agent-')
	const standIn = join(machine, SHIPPED_ROW.command)
	writeFileSync(standIn, '#!/bin/sh\nexit 97\n')
	chmodSync(standIn, 0o755)
	const folder = realpathSync(temporaryFolder('dialecte-fake-agent-'))
	const agent = await installFakeAgent({ folder })
	vi.stubEnv('PATH', [agent.binFolder, machine, process.env.PATH].join(delimiter))
	vi.stubEnv('XDG_STATE_HOME', temporaryFolder('dialecte-agent-state-'))
	expect(agent.binFolder.startsWith(folder + sep)).toBe(true)
	expect(resolved(SHIPPED_ROW.command)).toBe(join(agent.binFolder, SHIPPED_ROW.command))
	return agent
}

/** The first executable of that name on the PATH. */
function resolved(command: string): string | undefined {
	return (process.env.PATH ?? '')
		.split(delimiter)
		.map((entry) => join(entry, command))
		.find(function isExecutable(path) {
			try {
				accessSync(path, constants.X_OK)
				return true
			} catch {
				return false
			}
		})
}

/** The shipped row started in `cwd`, a session opened on it and set to `model`, stopped when the case ends. */
async function openedSession(params: { cwd: string; model: string }): Promise<RunnerSession> {
	const connection = await startAgent({ agent: SHIPPED_ROW, cwd: params.cwd })
	if ('refusal' in connection) throw new Error(connection.line)
	onTestFinished(async function stopAgent() {
		await connection.stop()
	})
	const session = await connection.openSession(openOf({ model: params.model }))
	if ('refusal' in session) throw new Error(session.line)
	return session
}

/** One prompt, and the text the agent said in it. */
async function prompted(params: { session: RunnerSession; text: string }) {
	let said = ''
	params.session.subscribe({
		listener(event) {
			if (event.kind !== 'update' || event.update.sessionUpdate !== 'agent_message_chunk') return
			said += (event.update.content as { text: string }).text
		},
	})
	const outcome = await params.session.prompt({ text: params.text, from: 'runner' })
	return { outcome, lines: said.trimEnd().split('\n') }
}

/** A station given its work and the verdict `approve`, and the verdict lines its last message then holds. */
const STATION_CASES: readonly {
	title: string
	station: string
	model: string
	files: Readonly<Record<string, string>>
	verdictLines: readonly string[]
}[] = [
	{
		title: 'an edit station',
		station: 'test-writer',
		model: 'sonnet',
		files: { 'greet.txt': 'a test\n', 'src/deep/greet.txt': 'a stub\n' },
		verdictLines: [],
	},
	{
		title: 'a judging station that takes the word',
		station: 'test-reviewer',
		model: 'haiku',
		files: { 'notes.txt': 'read\n' },
		verdictLines: ['verdict: approve'],
	},
	{
		title: 'a station whose words do not hold the verdict',
		station: 'fixer',
		model: 'sonnet',
		files: { 'src/fix.txt': 'a fix\n' },
		verdictLines: [],
	},
]

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('installFakeAgent', { timeout: AGENT_CASE_TIMEOUT }, () => {
	it('puts the pinned command on the PATH: the shipped row starts it and opens a session on it', async () => {
		const agent = await installedAgent()
		agent.give({ station: 'test-writer', work: { files: {} }, verdict: 'approve' })
		const cwd = temporaryFolder('dialecte-agent-cwd-')

		const connection = await startAgent({ agent: SHIPPED_ROW, cwd })
		if ('refusal' in connection) throw new Error(connection.line)
		onTestFinished(async function stopAgent() {
			await connection.stop()
		})
		const session = await connection.openSession(openOf({ model: 'sonnet' }))

		expect(session).toMatchObject({ how: 'new', sessionId: expect.any(String) })
	})

	it.each(STATION_CASES)(
		'$title: its files in the folder it runs in, its verdict line, four token parts, the model set',
		async ({ station, model, files, verdictLines }) => {
			const agent = await installedAgent()
			agent.give({ station, work: { files }, verdict: 'approve' })
			const cwd = temporaryFolder('dialecte-agent-cwd-')
			const session = await openedSession({ cwd, model })

			const { outcome, lines } = await prompted({ session, text: `do ${station}` })

			expect(outcome).toEqual({ kind: 'ended', stopReason: 'end_turn' })
			const written = Object.fromEntries(
				Object.keys(files).map((path) => [path, readFileSync(join(cwd, path), 'utf8')]),
			)
			expect(written).toEqual(files)
			expect(lines.filter((line) => line.startsWith('verdict:'))).toEqual(verdictLines)
			expect(lines.slice(lines.length - verdictLines.length)).toEqual(verdictLines)
			const observed = session.observation()
			expect(observed.setModel).toBe(model)
			expect(observed.servedModels).toEqual([model])
			const { input = 0, output = 0, cacheRead = 0, cacheWrite = 0, total } = observed.tokens
			expect(Math.min(input, output, cacheRead, cacheWrite)).toBeGreaterThan(0)
			expect(total).toBe(input + output + cacheRead + cacheWrite)
		},
	)

	it("runs the next station's work when given again, and keeps the log of both", async () => {
		const agent = await installedAgent()
		const cwd = temporaryFolder('dialecte-agent-cwd-')

		for (const [station, file] of [
			['test-writer', 'first.txt'],
			['implementer', 'second.txt'],
		] as const) {
			agent.give({ station, work: { files: { [file]: `${station}\n` } }, verdict: 'approve' })
			const session = await openedSession({ cwd, model: 'sonnet' })
			await prompted({ session, text: `do ${station}` })
		}

		expect(readFileSync(join(cwd, 'second.txt'), 'utf8')).toBe('implementer\n')
		const prompts = agent.log().flatMap(function promptOf(entry) {
			return entry.kind === 'received' && entry.message.method === 'session/prompt'
				? [JSON.stringify(entry.message.params)]
				: []
		})
		expect(prompts).toEqual([
			expect.stringContaining('do test-writer'),
			expect.stringContaining('do implementer'),
		])
	})

	it('exits before it answers when no work was given', async () => {
		await installedAgent()
		const cwd = temporaryFolder('dialecte-agent-cwd-')

		const connection = await startAgent({ agent: SHIPPED_ROW, cwd })
		if (!('refusal' in connection)) await connection.stop()

		expect(connection).toMatchObject({ refusal: 'agent-exited' })
	})
})
