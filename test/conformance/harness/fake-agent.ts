/** The fake agent of a world: the command of every agent row a runner can start, never the machine's own. */
import { randomUUID } from 'node:crypto'
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { fakeClaudeRowOf, shimOf } from '../../../src/factory/runner/__tests__/fake-agent-row.ts'
import { PRINT_AGENTS } from '../../../src/factory/runner/fallback/print-agents.constants.ts'
import { PINNED_AGENTS } from '../../../src/factory/runner/pinned-agents.constants.ts'
import { VERDICTS_BY_STATION } from '../../../src/factory/runner/station/station-run.constants.ts'
import { VERDICT_PREFIX } from '../../../src/factory/runner/station/verdict-line.constants.ts'
import {
	DONE_TEXT,
	FAILING_AGENT_TEXT,
	FAKE_AGENT_LAYOUT,
	TURN_END,
	UNSCRIPTED_EXIT_CODE,
} from './fake-agent.constants.ts'

import type { FakeAcpScript } from '../../../src/factory/runner/__tests__/fake-acp-script.types.ts'
import type { FakeAgent } from '../../../src/factory/runner/__tests__/fake-agent-row.ts'
import type { PinnedAgent } from '../../../src/factory/runner/runner.types.ts'
import type { FakeWorldAgent } from './fake-agent.types.ts'

/** A fake agent in `folder`, a folder of the world; its script and log stay below it. */
export async function installFakeAgent(params: { folder: string }): Promise<FakeWorldAgent> {
	const binFolder = join(params.folder, FAKE_AGENT_LAYOUT.bin)
	const guardFolder = join(params.folder, FAKE_AGENT_LAYOUT.guard)
	const commands = new Set([...PINNED_AGENTS, ...PRINT_AGENTS].map((row) => row.command))
	for (const folder of [binFolder, guardFolder]) {
		mkdirSync(folder, { recursive: true })
		for (const command of commands) writeFailingAgent({ folder, command })
	}

	/** Puts the pinned row's fake where its command is found, playing the kit's Claude script as `change` makes it. */
	function installPinned(pin: {
		row: PinnedAgent
		change(kit: FakeAcpScript): Partial<FakeAcpScript>
	}): FakeAgent {
		const folder = join(params.folder, FAKE_AGENT_LAYOUT.script, pin.row.id)
		const script = pin.change(scriptOf(fakeClaudeRowOf({ folder, script: {} })))
		const fake = fakeClaudeRowOf({ folder, script })
		shimOf({ fake, command: pin.row.command, folder: binFolder })
		return fake
	}
	const pinned = PINNED_AGENTS.map(function unscripted(row) {
		const fake = installPinned({
			row,
			change(kit) {
				const exitInstead = { steps: [], code: UNSCRIPTED_EXIT_CODE }
				return { initialize: { ...initializeOf({ row, kit }), exitInstead } }
			},
		})
		return { row, fake }
	})

	return {
		binFolder,
		guardFolder,
		give({ station, work, verdict }) {
			const writes = Object.entries(work.files).map(function writeOf([path, text]) {
				return { kind: 'write-file' as const, path, text }
			})
			const said = { kind: 'chunk' as const, text: lastMessageOf({ station, verdict }) }
			for (const { row } of pinned) {
				installPinned({
					row,
					change(kit) {
						return {
							initialize: initializeOf({ row, kit }),
							// a run's session is its own: a session still open holds its id's lock
							session: { ...kit.session, sessionId: randomUUID() },
							turns: [{ steps: [...writes, said], end: TURN_END }],
						}
					},
				})
			}
		},
		log: () => pinned.flatMap(({ fake }) => fake.log()),
	}
}

function writeFailingAgent(params: { folder: string; command: string }): void {
	const path = join(params.folder, params.command)
	writeFileSync(path, FAILING_AGENT_TEXT)
	chmodSync(path, 0o755)
}

/** The script the fake was given: the kit's whole Claude script, with what was changed in it. */
function scriptOf(fake: FakeAgent): FakeAcpScript {
	return JSON.parse(readFileSync(String(fake.row.env.FAKE_ACP_SCRIPT), 'utf8'))
}

/** What the row's fake answers to `initialize`: the kit's capabilities, the version and protocol the row pins. */
function initializeOf(params: {
	row: PinnedAgent
	kit: FakeAcpScript
}): FakeAcpScript['initialize'] {
	const { row, kit } = params
	return {
		...kit.initialize,
		protocolVersion: row.protocolVersion,
		agentInfo: { name: row.id, version: row.adapterVersion },
	}
}

/** The station's last message: it ends with the verdict line when the station takes that word. */
function lastMessageOf(params: { station: string; verdict: string }): string {
	const { station, verdict } = params
	const takes = Object.entries(VERDICTS_BY_STATION).some(function takesIt([name, { words }]) {
		return name === station && words.includes(verdict)
	})
	return takes ? `${DONE_TEXT}\n${VERDICT_PREFIX}${verdict}` : DONE_TEXT
}
