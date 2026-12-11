/** The repository-cli stand-ins the card tests pass in place of the real probe (which runs the repository's own bin): a repository with no cli, one with a cli, and a fake installed cli. */
import { chmodSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	FAKE_CLI_BIN_FOLDER,
	FAKE_CLI_BIN_NAME,
	FAKE_CLI_LINK_TARGET,
	FAKE_CLI_PACKAGE_FOLDER,
	FAKE_CLI_SCRIPT_FILE,
} from './repository-cli-probe.constants.ts'

import type { HandoverProbe } from '../src/lib/handover/handover.types.ts'

/** A repository whose own cli cannot run hand-overs: answers false at once (the card names the writer's cli). */
export function noRepositoryCli(): boolean {
	return false
}

/** A repository whose own cli runs hand-overs: answers true at once (the card names `bash commit.sh`). */
export function repositoryCli(): boolean {
	return true
}

/** A probe that answers `answer` and keeps what it was asked, one entry per call. */
export function recordingProbe(params: { answer: boolean }): {
	probe: HandoverProbe
	calls: Array<Parameters<HandoverProbe>[0]>
} {
	const calls: Array<Parameters<HandoverProbe>[0]> = []
	return {
		probe: function recordedProbe(asked) {
			calls.push(asked)
			return params.answer
		},
		calls,
	}
}

/** Installs a fake `@dialecte/cli` in `folder`/node_modules: its `cli.js` is `script`, linked as `.bin/dialecte`. */
export function writeFakeCli(params: { folder: string; script: string }): void {
	const cli = join(params.folder, FAKE_CLI_PACKAGE_FOLDER)
	mkdirSync(cli, { recursive: true })
	writeFileSync(
		join(cli, 'package.json'),
		JSON.stringify({ name: '@dialecte/cli', bin: { dialecte: FAKE_CLI_SCRIPT_FILE } }),
	)
	writeFileSync(join(cli, FAKE_CLI_SCRIPT_FILE), params.script)
	chmodSync(join(cli, FAKE_CLI_SCRIPT_FILE), 0o755)
	writeBinLink({ folder: params.folder })
}

/** Links `.bin/dialecte` in `folder`/node_modules to the fake cli's script (dangling when no cli was written). */
export function writeBinLink(params: { folder: string }): void {
	const bin = join(params.folder, FAKE_CLI_BIN_FOLDER)
	mkdirSync(bin, { recursive: true })
	symlinkSync(FAKE_CLI_LINK_TARGET, join(bin, FAKE_CLI_BIN_NAME))
}
