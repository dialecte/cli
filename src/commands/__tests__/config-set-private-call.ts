/** The helpers of the `config set` private-value tests: a captured call, the user list, what a local file reads as. */
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

import { callOf, outputOf } from '../../../test/config-call.ts'
import { CLI_SOURCE } from '../../../test/handover-store-scenario.constants.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { readConfigFile } from '../../lib/config/read-config-file.ts'
import { runConfig } from '../config.ts'
import { setAnswerOf } from './config-set-call.ts'
import {
	LIST_UNREADABLE_PATTERN,
	SPAWN_KEPT_VARIABLES,
} from './config-set-private-call.constants.ts'

import type { SettingsWorkspace } from '../../lib/config/__tests__/settings-workspace.types.ts'
import type { CapturedSet, ListRefusal } from './config-set-private-call.types.ts'

/** `runConfig` on `argv` with the warnings and the standard error writes captured; a throw is named. */
export async function capturedSetOf(params: {
	workspace: SettingsWorkspace
	argv: string[]
	cwd?: string
}): Promise<CapturedSet> {
	const captured = await outputOf(() => runConfig(callOf(params)))
	const { outcome } = captured
	return {
		thrown: 'thrown' in outcome ? outcome.thrown : null,
		warnings: captured.warnings,
		stderr: captured.stderr,
		answer: 'result' in outcome ? setAnswerOf(outcome.result) : null,
	}
}

/** True when `word` is in a printed line, a warning, a stderr text or the name of a throw. */
export function leaksWord(params: { captured: CapturedSet; word: string }): boolean {
	const { captured } = params
	const texts = [
		captured.thrown ?? '',
		...captured.warnings,
		...captured.stderr,
		...(captured.answer?.lines ?? []),
	]
	return texts.some((text) => text.includes(params.word))
}

/** What the local file holds at the top-level `key`: undefined when the file or the key is absent. */
export function localValueOf(params: { workspace: SettingsWorkspace; key: string }): unknown {
	const read = readConfigFile({ file: params.workspace.localFile, layer: 'local' })
	if (read.missing) return undefined
	return read.entries.find((entry) => entry.key === params.key)?.value
}

/** The user file of the forbidden words: a file holding `text`, or a folder when `text` is `folder`. */
export function writeUserList(params: {
	workspace: SettingsWorkspace
	text: string | 'folder'
}): void {
	const { workspace, text } = params
	mkdirSync(dirname(workspace.forbiddenWordsFile), { recursive: true })
	if (text === 'folder') mkdirSync(workspace.forbiddenWordsFile)
	else writeFileSync(workspace.forbiddenWordsFile, text)
}

/** The file, line and problem of a refusal for a forbidden list `set` cannot read; null for any other line. */
export function listRefusalOf(line: string): ListRefusal | null {
	const parts = LIST_UNREADABLE_PATTERN.exec(line)
	if (parts === null) return null
	return { file: parts[1] ?? '', line: Number(parts[2]), problem: parts[3] ?? '' }
}

/** The cli run as a process in the workspace with a cleaned environment: kept variables, a scratch home. */
export function spawnedCliOf(params: { workspace: SettingsWorkspace; argv: string[] }): {
	status: number | null
	stdout: string
} {
	const kept = SPAWN_KEPT_VARIABLES.flatMap((name) =>
		process.env[name] === undefined ? [] : [[name, process.env[name]] as const],
	)
	const result = spawnSync(process.execPath, [CLI_SOURCE, ...params.argv], {
		encoding: 'utf8',
		cwd: params.workspace.root,
		env: {
			...Object.fromEntries(kept),
			HOME: temporaryFolder('dialecte-cli-home-'),
			XDG_CONFIG_HOME: params.workspace.environment.XDG_CONFIG_HOME,
			GIT_CONFIG_NOSYSTEM: '1',
		},
	})
	return { status: result.status, stdout: result.stdout }
}
