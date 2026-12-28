/** A print row pointing at the fake agent run with `-p`, its script and log in a folder of the case's own. */
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

import type { FakeLogEntry, FakePrintAgent, FakePrintScript } from './fake-acp-script.types.ts'

const FAKE_AGENT_PATH = fileURLToPath(new URL('./fake-acp-agent.ts', import.meta.url))

/** Writes the script, and returns the fake with a `claude-print` row that runs it. */
export function fakePrintAgentOf(params: { script: FakePrintScript }): FakePrintAgent {
	const folder = mkdtempSync(join(tmpdir(), 'dialecte-fake-print-'))
	const scriptPath = join(folder, 'script.json')
	const logPath = join(folder, 'log.jsonl')
	writeFileSync(scriptPath, JSON.stringify(params.script))
	appendFileSync(logPath, '')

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

	return {
		agent: {
			id: 'claude-print',
			command: process.execPath,
			args: [FAKE_AGENT_PATH],
			env: { FAKE_PRINT_SCRIPT: scriptPath, FAKE_ACP_LOG: logPath },
			profile: 'claude-code',
			minimumVersion: '2.1.347',
		},
		log,
		dispose: () => rmSync(folder, { recursive: true, force: true }),
	}
}
