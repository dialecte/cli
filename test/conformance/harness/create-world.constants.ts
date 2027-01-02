/** The texts and the layout of a scratch world: its package, its lot's brief and plan. */
import { GIGABYTE } from '../../../src/lib/heavy/machine-load.constants.ts'
import { BRIEF_SCHEMA } from '../../../src/lib/store/brief.constants.ts'
import { PLAN_FILE, PLAN_WIRING_TABLE_TEXT } from '../../brief-workspace.constants.ts'
import { WORLD_BRANCH } from './build-cli.constants.ts'

/** The folders and files of a world, by name, each directly below its folder. */
export const WORLD_LAYOUT = {
	repository: 'repository',
	remote: 'remote.git',
	lot: 'lot',
	state: 'state',
	data: 'data',
	config: 'config',
	cache: 'cache',
	temporary: 'tmp',
	scratch: 'scratch',
	gitConfig: 'gitconfig',
	host: 'host',
	agent: 'agent',
} as const

/**
 * The date of the world's setup commit, as author and committer: two worlds built in different seconds have the same
 * base ids. Only that commit: a walk's own commits stay on the clock, which the reading of a landed lot relies on.
 */
export const WORLD_COMMIT_DATE = '2026-01-01T00:00:00Z'

/** The one step of the lot, as the plan heads it. */
const STEP_HEADING = '## 1. Greet'

/** The files the lot writes: its scope, and what its one hand-over lot holds. */
const SCOPE = ['src/greet.ts', 'src/greet.test.ts']

/** The plan the brief points to. */
export const WORLD_PLAN_TEXT = `# The plan\n\n${STEP_HEADING}\n\nGreet a name.\n${PLAN_WIRING_TABLE_TEXT}`

/** The lot's brief, but for the repository: that is where the world puts it. */
export const WORLD_BRIEF = {
	schema: BRIEF_SCHEMA,
	feature: 'greet',
	branch: 'feat/greet',
	base: WORLD_BRANCH,
	goal: 'A name is greeted.',
	plan: PLAN_FILE,
	scope: SCOPE,
	steps: [{ title: 'greet a name', spec: STEP_HEADING, behaviours: ['a name -> its greeting'] }],
	lots: [{ paths: SCOPE, message: 'feat: greet a name' }],
} as const

/** The package's own files: `node:test` files over ES modules, nothing to install. */
export const WORLD_PACKAGE_FILES: Readonly<Record<string, string>> = {
	'package.json': `${JSON.stringify({ name: 'greeting', type: 'module' }, null, '\t')}\n`,
	'.gitignore': 'node_modules\n',
	'src/index.ts': 'export {}\n',
}

/** The preload of every node process of a world: it pins the free disk that process reads. */
export const DISK_PIN_PRELOAD = new URL('./pin-disk-free.ts', import.meta.url)

/** The free disk a node process of a world reads, far above the floor of `lot start`: 1 TiB. */
export const PINNED_FREE_BYTES = 1024 * GIGABYTE
