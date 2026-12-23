/** The helpers of the hidden-refusal and private-list tests of `config`. */
import { renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { callOf, outputOf } from '../../../test/config-call.ts'
import { createScratchRepository, temporaryFolder } from '../../../test/scratch-repository.ts'
import { runConfig } from '../config.ts'
import { SECRET_WORD } from './config-set-private-call.constants.ts'

import type { SettingsWorkspace } from '../../lib/config/__tests__/settings-workspace.types.ts'
import type { SilentCall } from './config-hidden-call.types.ts'

/** A repository whose `.git` file names a folder that is gone: git cannot locate its settings files. */
export function createUnlocatedRepository(): string {
	const root = createScratchRepository()
	const gitDir = join(temporaryFolder('dialecte-git-dir-'), 'elsewhere')
	renameSync(join(root, '.git'), gitDir)
	writeFileSync(join(root, '.git'), `gitdir: ${gitDir}\n`)
	rmSync(gitDir, { recursive: true })
	return root
}

/**
 * One `runConfig` call with the warnings and the standard error captured: its exit code, lines, JSON when the output
 * is JSON, and whether `SECRET_WORD` shows in anything the call printed, wrote or threw.
 */
export async function silentCallOf(params: {
	workspace: SettingsWorkspace
	argv: string[]
}): Promise<SilentCall> {
	const captured = await outputOf(() => runConfig(callOf(params)))
	const { outcome } = captured
	const output = 'result' in outcome ? outcome.result.output : ''
	const thrown = 'thrown' in outcome ? outcome.thrown : ''
	const texts = [thrown, output, ...captured.warnings, ...captured.stderr]
	return {
		exitCode: 'result' in outcome ? outcome.result.exitCode : undefined,
		lines: output.split('\n'),
		json: params.argv.includes('--json') ? JSON.parse(output) : undefined,
		leaked: texts.some((text) => text.includes(SECRET_WORD)),
	}
}
