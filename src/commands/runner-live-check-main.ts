/**
 * `npm run runner:live` checks the pinned agent's open facts against the real agent, which the person installed and
 * signed in. A contributor action (the agent, its login and the network), never the suite; no build entry, so never
 * shipped. It installs, downloads and signs in nothing.
 */
import { fileURLToPath } from 'node:url'

import { liveRecordsOf, liveRefusalOf } from '../factory/runner/live-check/live-check-probes.ts'
import { signInRefusalIn } from '../factory/runner/live-check/live-check-sign-in.ts'
import {
	liveCheckLinesOf,
	liveCheckVerdictOf,
} from '../factory/runner/live-check/live-check-verdict.ts'
import { LIVE_FOLDER_PREFIX } from '../factory/runner/live-check/live-check.constants.ts'
import { printCommandResult } from '../lib/print/command-output.ts'
import { printLines } from '../lib/print/print.ts'
import { makeScratchFolder } from '../lib/scratch/make-scratch-folder.ts'
import { defaultRunnerDeps } from './runner-deps.ts'
import { refusedOf } from './runner-render.ts'

const deps = defaultRunnerDeps({
	env: process.env,
	cwd: process.cwd(),
	out: (line) => printLines({ stream: 'stdout', lines: [line] }),
})
const context = {
	...deps,
	makeFolder: () =>
		makeScratchFolder({ purpose: LIVE_FOLDER_PREFIX, env: process.env, cwd: process.cwd() }),
	probeServer: {
		command: process.execPath,
		args: [fileURLToPath(new URL('./runner-probe-mcp-server.ts', import.meta.url))],
	},
}
const refusal = await liveRefusalOf(context)
const records = refusal === undefined ? await liveRecordsOf(context) : []
const refused = refusal ?? signInRefusalIn(records)
if (refused === undefined) {
	const verdict = liveCheckVerdictOf({ records })
	printLines({ stream: 'stdout', lines: liveCheckLinesOf(verdict) })
	process.exitCode = verdict.probes.every((probe) => probe.verdict === 'pass') ? 0 : 1
} else {
	await printCommandResult({ result: refusedOf({ refusal: refused, json: false }) })
}
