/** A scratch world: a package, its bare remote, a brief and plan, and the environment its processes are given. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { delimiter, join, relative } from 'node:path'

import { DIALECTE_RUNNER_AGENT_ENV } from '../../../src/factory/runner/station/run-station.constants.ts'
import {
	CONFIG_SCHEMA_KEY,
	CONFIG_SCHEMA_VERSION,
	PERSONAL_CONFIG_FILE_NAME,
	PERSONAL_CONFIG_FOLDER_NAME,
} from '../../../src/lib/config/config.constants.ts'
import { GITHUB_CHANGE_REQUEST_TEMPLATE } from '../../../src/lib/host/github/github.constants.ts'
import { HOST_VENDOR_NAMES } from '../../../src/lib/host/host.constants.ts'
import { CACHE_LOCATION } from '../../../src/lib/knowledge/standard/standard-cache.constants.ts'
import { CI_WORKFLOW_PATH } from '../../../src/lib/landing/flow.constants.ts'
import { CONFIG_HOME_VARIABLE } from '../../../src/lib/rules/forbidden-words.constants.ts'
import { SCRATCH_VARIABLE } from '../../../src/lib/scratch/scratch.constants.ts'
import { DATA_HOME_VARIABLE, STATE_HOME_VARIABLE } from '../../../src/lib/store/store.constants.ts'
import { COMMIT_PLAN_FOLDER } from '../../../src/lib/workspace.constants.ts'
import { BRIEF_FILE, PLAN_FILE } from '../../brief-workspace.constants.ts'
import { SUITE_GIT_CONFIG_FILE } from '../../git-environment.constants.ts'
import { cliTemplate } from '../../lot-describe.ts'
import { git, initializeRepository, writeFiles } from '../../scratch-repository.ts'
import { PACKAGE_ROOT, WORLD_BRANCH } from './build-cli.constants.ts'
import {
	DISK_PIN_PRELOAD,
	WORLD_BRIEF,
	WORLD_COMMIT_DATE,
	WORLD_LAYOUT,
	WORLD_PACKAGE_FILES,
	WORLD_PLAN_TEXT,
} from './create-world.constants.ts'
import { installFakeAgent } from './fake-agent.ts'
import { installFakeHost } from './fake-host.ts'

import type { CreatedWorld } from './create-world.types.ts'

/** A new world in `folder`, an empty folder of the run. */
export async function createWorld(params: { folder: string }): Promise<CreatedWorld> {
	const { folder } = params
	const { repository, remote } = createRepository({ folder })
	const host = await installFakeHost({
		folder: join(folder, WORLD_LAYOUT.host),
		remote,
		checks: 'green',
	})
	const agent = await installFakeAgent({ folder: join(folder, WORLD_LAYOUT.agent) })
	const path = [host.binFolder, agent.binFolder, agent.guardFolder, process.env.PATH ?? '']
	return {
		folder,
		repository,
		briefPath: writeBrief({ folder, repository }),
		environment: {
			...createEnvironment({ folder }),
			PATH: path.join(delimiter),
		},
		hostStateFile: host.stateFile,
		fakeAgent: agent,
	}
}

/** The package's repository with the CI workflow and template of this one, pushed to a bare remote of the world. */
function createRepository(params: { folder: string }): { repository: string; remote: string } {
	const { folder } = params
	const repository = initializeRepository({
		root: join(folder, WORLD_LAYOUT.repository),
		date: WORLD_COMMIT_DATE,
		files: {
			...WORLD_PACKAGE_FILES,
			[CI_WORKFLOW_PATH]: readFileSync(join(PACKAGE_ROOT, CI_WORKFLOW_PATH), 'utf8'),
			[GITHUB_CHANGE_REQUEST_TEMPLATE]: cliTemplate(),
		},
	})
	const remote = join(folder, WORLD_LAYOUT.remote)
	git({ root: folder, args: ['init', '-q', '--bare', '-b', WORLD_BRANCH, remote] })
	git({ root: repository, args: ['remote', 'add', 'origin', remote] })
	git({ root: repository, args: ['push', '-q', '-u', 'origin', WORLD_BRANCH] })
	return { repository, remote }
}

/** The brief and its plan, in the folder that makes the world's folder the workspace; the brief's path. */
function writeBrief(params: { folder: string; repository: string }): string {
	const briefFolder = join(params.folder, COMMIT_PLAN_FOLDER, WORLD_LAYOUT.lot)
	const brief = { ...WORLD_BRIEF, repository: relative(briefFolder, params.repository) }
	writeFiles({
		root: briefFolder,
		files: {
			[BRIEF_FILE]: `${JSON.stringify(brief, null, '\t')}\n`,
			[PLAN_FILE]: WORLD_PLAN_TEXT,
		},
	})
	return join(briefFolder, BRIEF_FILE)
}

/** The variables that keep a process of the world writing below its folder, with the files they name. */
function createEnvironment(params: { folder: string }): Record<string, string> {
	function below(name: string): string {
		return join(params.folder, name)
	}
	const config = below(WORLD_LAYOUT.config)
	const temporary = below(WORLD_LAYOUT.temporary)
	const gitConfig = below(WORLD_LAYOUT.gitConfig)
	mkdirSync(temporary, { recursive: true })
	writeFiles({
		root: join(config, PERSONAL_CONFIG_FOLDER_NAME),
		files: {
			[PERSONAL_CONFIG_FILE_NAME]: `${CONFIG_SCHEMA_KEY}: ${CONFIG_SCHEMA_VERSION}\nhost: ${HOST_VENDOR_NAMES[0]}\n`,
		},
	})
	// the suite's settings (no background maintenance), copied: all a world reads is in its folder
	writeFileSync(gitConfig, readFileSync(SUITE_GIT_CONFIG_FILE, 'utf8'))
	return {
		[STATE_HOME_VARIABLE]: below(WORLD_LAYOUT.state),
		[DATA_HOME_VARIABLE]: below(WORLD_LAYOUT.data),
		[CONFIG_HOME_VARIABLE]: config,
		[CACHE_LOCATION.environmentVariable]: below(WORLD_LAYOUT.cache),
		[SCRATCH_VARIABLE]: below(WORLD_LAYOUT.scratch),
		TMPDIR: temporary,
		GIT_CONFIG_GLOBAL: gitConfig,
		GIT_CONFIG_NOSYSTEM: '1',
		NODE_OPTIONS: nodeOptionsWithDiskPin(),
		// a world played from inside a runner's agent is not that agent's session
		[DIALECTE_RUNNER_AGENT_ENV]: '',
	}
}

/** The inherited `NODE_OPTIONS`, if any, and the preload that pins the free disk. */
function nodeOptionsWithDiskPin(): string {
	const preload = `--import ${DISK_PIN_PRELOAD.href}`
	return [process.env.NODE_OPTIONS, preload].filter(Boolean).join(' ')
}
