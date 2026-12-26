/** The folders, texts and figures of a world's fake agent. */
import type { FakeTurnEnd } from '../../../src/factory/runner/__tests__/fake-acp-script.types.ts'

/** The folders of a world's fake agent, each directly below its folder. */
export const FAKE_AGENT_LAYOUT = {
	/** The fakes: first of the two on the PATH. */
	bin: 'bin',
	/** Behind the fakes: what a command resolves to once its fake is gone. */
	guard: 'guard',
	/** The script and log of each pinned row's fake, one folder a row. */
	script: 'script',
} as const

/** An executable that only fails: no run of it can pass for an agent's. */
export const FAILING_AGENT_TEXT = `#!/bin/sh
echo 'no agent is scripted here, and the real one is never reached from a world' >&2
exit 1
`

/** The exit code of the pinned fake when no work was given to it. */
export const UNSCRIPTED_EXIT_CODE = 1

/** What the pinned fake says once its work is written, before the verdict line. */
export const DONE_TEXT = 'done'

/** How its turn ends: every part of the tokens counted, the model it was set to reported as served. */
export const TURN_END: FakeTurnEnd = {
	kind: 'result',
	stopReason: 'end_turn',
	usage: {
		inputTokens: 100,
		outputTokens: 20,
		cachedReadTokens: 30,
		cachedWriteTokens: 10,
		totalTokens: 160,
	},
	servesSetModel: true,
}
