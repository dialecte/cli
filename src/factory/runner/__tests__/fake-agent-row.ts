/** A pinned-agent row pointing at the fake ACP agent, with its script and log in a folder of the case's own. */
import {
	appendFileSync,
	chmodSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import type { PinnedAgent } from '../runner.types.ts'
import type { FakeAcpScript, FakeLogEntry } from './fake-acp-script.types.ts'

const FAKE_AGENT_PATH = fileURLToPath(new URL('./fake-acp-agent.ts', import.meta.url))

/** The pinned version and protocol of the fake's row; the script answers them unless a case says otherwise. */
export const FAKE_ADAPTER_VERSION = '1.2.3'
export const FAKE_PROTOCOL_VERSION = 1

/** A fake agent ready to start: its row, its folder, and what it logged. */
export type FakeAgent = {
	row: PinnedAgent
	folder: string
	/** What the fake logged so far, in order. */
	log(): readonly FakeLogEntry[]
	/** The messages the fake received, in order. */
	received(): readonly Readonly<Record<string, unknown>>[]
	/** The pid the fake logged at its start; undefined before it started. */
	pid(): number | undefined
	/** Kills what the fake left (itself and its logged children), whatever one kill raised, removes the folder, then raises the first error. */
	dispose(): void
}

/** SIGKILLs a pid, ignoring one already gone (ESRCH) and raising any other error. */
export function killQuietly(params: { pid: number }): void {
	try {
		process.kill(params.pid, 'SIGKILL')
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== 'ESRCH') throw error
	}
}

/** One shell word, whatever it holds. */
function quoted(word: string): string {
	return `'${word.replaceAll("'", "'\\''")}'`
}

/** Writes the fake as an executable named `command` in `folder`, so a row that names the command starts it. */
export function shimOf(params: { fake: FakeAgent; command: string; folder: string }): void {
	const { row } = params.fake
	const env = Object.entries(row.env).map(function assignmentOf([name, value]) {
		return `${name}=${quoted(value)}`
	})
	const words = [row.command, ...row.args].map(quoted)
	const path = join(params.folder, params.command)
	writeFileSync(path, `#!/bin/sh\nexec env ${env.join(' ')} ${words.join(' ')}\n`)
	chmodSync(path, 0o755)
}

/** Writes the script, and returns the fake with a row that spawns it (`rowOverrides` change the row). */
export function fakeAgentOf(params: {
	script: FakeAcpScript
	rowOverrides?: Partial<PinnedAgent>
	/** Where the script and log go (default a new temporary folder); a log already there is kept. */
	folder?: string
}): FakeAgent {
	const folder = params.folder ?? mkdtempSync(join(tmpdir(), 'dialecte-fake-acp-'))
	mkdirSync(folder, { recursive: true })
	const scriptPath = join(folder, 'script.json')
	const logPath = join(folder, 'log.jsonl')
	writeFileSync(scriptPath, JSON.stringify(params.script))
	appendFileSync(logPath, '')
	const baseRow: PinnedAgent = {
		schema: 1,
		id: 'agent-a',
		command: process.execPath,
		args: [FAKE_AGENT_PATH],
		env: { FAKE_ACP_SCRIPT: scriptPath, FAKE_ACP_LOG: logPath },
		adapterVersion: FAKE_ADAPTER_VERSION,
		protocolVersion: FAKE_PROTOCOL_VERSION,
		profile: 'acp-generic',
		expects: [],
	}
	const row: PinnedAgent = {
		...baseRow,
		...params.rowOverrides,
		env: { ...baseRow.env, ...params.rowOverrides?.env },
	}

	function log(): readonly FakeLogEntry[] {
		return readFileSync(logPath, 'utf8')
			.split('\n')
			.filter(function isLine(line) {
				return line !== ''
			})
			.map(function parsed(line) {
				return JSON.parse(line) as FakeLogEntry
			})
	}

	function received() {
		return log().flatMap(function messageOf(entry) {
			return entry.kind === 'received' ? [entry.message] : []
		})
	}

	function pid(): number | undefined {
		const start = log().find(function isStart(entry) {
			return entry.kind === 'start'
		})
		return start?.kind === 'start' ? start.pid : undefined
	}

	function dispose(): void {
		const pids = log().flatMap(function pidOf(entry) {
			return entry.kind === 'start' || entry.kind === 'child' ? [entry.pid] : []
		})
		let firstError: unknown
		for (const each of pids) {
			try {
				killQuietly({ pid: each })
			} catch (error) {
				firstError ??= error
			}
		}
		rmSync(folder, { recursive: true, force: true })
		if (firstError !== undefined) throw firstError
	}

	return { row, folder, log, received, pid, dispose }
}

/** The whole script of a Claude adapter the fake plays: every capability, the models `haiku`, `sonnet` and `opus`. */
const CLAUDE_SCRIPT: FakeAcpScript = {
	initialize: {
		protocolVersion: FAKE_PROTOCOL_VERSION,
		agentInfo: { name: 'claude-agent-acp', version: FAKE_ADAPTER_VERSION },
		agentCapabilities: {
			loadSession: true,
			mcpCapabilities: { http: true, sse: false },
			sessionCapabilities: { resume: {}, close: {}, list: {} },
		},
		authMethods: [],
	},
	loggedEnvKeys: ['DIALECTE_RUNNER_AGENT'],
	session: {
		sessionId: 'session-claude',
		models: [{ value: 'haiku' }, { value: 'sonnet' }, { value: 'opus' }],
		model: 'opus',
		modes: ['default', 'acceptEdits', 'plan'],
		mode: 'default',
	},
	turns: [],
	answerClose: true,
}

/** A fake whose row is the Claude profile's: `script` changes what the whole Claude script above plays. */
export function fakeClaudeRowOf(params: {
	script: Partial<FakeAcpScript>
	folder?: string
}): FakeAgent {
	return fakeAgentOf({
		folder: params.folder,
		script: { ...CLAUDE_SCRIPT, ...params.script },
		rowOverrides: {
			id: 'claude-agent-acp',
			profile: 'claude-code',
			expects: ['load', 'resume', 'close', 'list'],
		},
	})
}
