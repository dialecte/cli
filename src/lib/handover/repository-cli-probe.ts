import { spawnSync } from 'node:child_process'
import { closeSync, existsSync, openSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'

import { INSTALLED_CLI_BIN_PATH } from '../gate/gate-config.constants.ts'
import { makeScratchFolder } from '../scratch/make-scratch-folder.ts'
import {
	HANDOVER_PROBE_ANSWER,
	HANDOVER_PROBE_ARGUMENTS,
	HANDOVER_PROBE_FOLDER_PREFIX,
} from './handover.constants.ts'

import type { HandoverProbe, RepositoryCliAnswer } from './handover.types.ts'

/** The repository installs a cli that runs hand-overs: it answers the probe `commit.sh` sends. */
export function probeRepositoryCli(params: Parameters<HandoverProbe>[0]): boolean {
	return askRepositoryCli(params) === 'runs'
}

/**
 * Asks the repository's own cli (its `node_modules/.bin/dialecte`, never `npx`, its cache or a parent folder)
 * whether it runs hand-overs: `absent` without a bin (nothing is spawned), `timed-out` when it does not answer
 * in time, `runs` when it answers the probe, `lacks` for anything else (an older cli, a bin that cannot start).
 */
export function askRepositoryCli(params: Parameters<HandoverProbe>[0]): RepositoryCliAnswer {
	const bin = join(params.root, INSTALLED_CLI_BIN_PATH)
	if (!existsSync(bin)) return 'absent'
	// the answer goes to a file, not a pipe: a process the probe left behind cannot hold the wait open
	const folder = makeScratchFolder({ purpose: HANDOVER_PROBE_FOLDER_PREFIX, cwd: params.root })
	const answerPath = join(folder, 'answer.txt')
	const answer = openSync(answerPath, 'w')
	try {
		const probe = spawnSync(bin, HANDOVER_PROBE_ARGUMENTS, {
			cwd: params.root,
			stdio: ['ignore', answer, 'ignore'],
			timeout: params.timeout,
			killSignal: 'SIGKILL',
		})
		if ((probe.error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT') return 'timed-out'
		const runs =
			probe.status === 0 && readFileSync(answerPath, 'utf8').includes(HANDOVER_PROBE_ANSWER)
		return runs ? 'runs' : 'lacks'
	} finally {
		closeSync(answer)
		rmSync(folder, { recursive: true, force: true })
	}
}
