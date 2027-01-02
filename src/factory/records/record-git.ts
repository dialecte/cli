/** The store's own git: no hook, no inherited repository, and a failure told by the command and git's words. */
import { spawnSync } from 'node:child_process'

import { endedBySignalOf } from '../ended-by-signal.ts'
import {
	DROPPED_GIT_VARIABLES,
	GIT_ENVIRONMENT,
	GIT_SETTINGS,
	MOST_GIT_OUTPUT_BYTES,
	HOOK_DISABLED,
	STORE_WHYS,
} from './record-store.constants.ts'

import type { GitRun, GitRunParams } from './record-store.types.ts'

/** One git command in `root`. It answers `ok` on exit 0 only; `stderr` is kept for the reads that refuse any word. */
export function runRecordGit(params: GitRunParams): GitRun {
	const { root, args, input, variables, settings, disabledHooks = [] } = params
	const command = `git ${args[0]}`
	const configured = [...GIT_SETTINGS, ...(settings ?? [])].flatMap(function setting(value) {
		return ['-c', value]
	})
	const disabled = disabledHooks.map(function disabling(name) {
		return `--config-env=hook.${name}.enabled=${HOOK_DISABLED.variable}`
	})
	const result = spawnSync('git', [...configured, ...disabled, ...args], {
		cwd: root,
		input,
		maxBuffer: MOST_GIT_OUTPUT_BYTES,
		env: environmentOf({ ...variables, [HOOK_DISABLED.variable]: HOOK_DISABLED.value }),
	})
	if (result.status === null) {
		const code = (result.error as NodeJS.ErrnoException | undefined)?.code
		const reason =
			endedBySignalOf(result) ??
			(code === 'ENOBUFS'
				? STORE_WHYS.outputTooLarge.replace('{bytes}', String(MOST_GIT_OUTPUT_BYTES))
				: (code ?? `ended by ${result.signal}`))
		return { ok: false, status: null, why: `${command}: ${reason}` }
	}
	const stderr = result.stderr.toString().trim()
	const why = `${command}: ${stderr}`
	if (result.status !== 0) return { ok: false, status: result.status, why }
	return { ok: true, stdout: result.stdout, stderr, why }
}

function environmentOf(variables: GitRunParams['variables']): NodeJS.ProcessEnv {
	const inherited = Object.fromEntries(
		Object.entries(process.env).filter(function isKept([name]) {
			return !DROPPED_GIT_VARIABLES.includes(name)
		}),
	)
	return { ...inherited, ...GIT_ENVIRONMENT, ...variables }
}
