/** The repositories whose targets a start of a new worktree leaves, or fails to sync, as `lot start` rows. */
import { appendFileSync, chmodSync, mkdirSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'

import { writeFiles } from './scratch-repository.ts'
import { createSkillsStart, syncAndCommitMain, syncMain } from './skills-start-lot.ts'
import { commitAll, commitForced, editManifest } from './skills-station-lot.ts'

import { vi } from 'vitest'

import type { StartWorkspace } from './lot-start-workspace.types.ts'

export function linkedFolder(): StartWorkspace {
	const start = createSkillsStart({
		files: { 'team/.dialecte-skills.json': '{ "installed": [] }\n' },
	})
	mkdirSync(join(start.repository, '.claude'))
	symlinkSync('../team', join(start.repository, '.claude/skills'))
	commitAll(start.repository)
	return start
}

export function committedSkills(): StartWorkspace {
	const start = createSkillsStart()
	syncAndCommitMain({ start, agents: 'claude', vendor: 'openai', paths: ['.claude'] })
	return start
}

export function committedManifestSkillsIgnored(): StartWorkspace {
	const start = createSkillsStart({ files: { '.gitignore': '.claude/skills/dialecte-lot\n' } })
	syncAndCommitMain({
		start,
		agents: 'claude',
		vendor: 'openai',
		paths: ['.claude/skills/.dialecte-skills.json'],
	})
	return start
}

export function usersOwnFolder(): StartWorkspace {
	const start = createSkillsStart({
		files: { '.claude/skills/dialecte-lot/SKILL.md': 'mine\n' },
	})
	vi.stubEnv('CLAUDECODE', '1')
	return start
}

/** Two targets and no vendor, the main checkout's path holding a space. */
export function noVendor(): StartWorkspace {
	const start = createSkillsStart({ repositoryFolder: 'my repo' })
	syncMain({ start, agents: 'claude,agents', vendor: undefined })
	return start
}

/** Two installed dependencies ship one skill: the packages are the workspace's, which its worktrees resolve. */
export function twoPackagesOneSkill(): StartWorkspace {
	const start = createSkillsStart()
	writeFiles({
		root: start.repository,
		files: {
			'package.json': '{ "name": "demo", "dependencies": { "a": "1.0.0", "b": "1.0.0" } }\n',
		},
	})
	commitAll(start.repository)
	for (const name of ['a', 'b'])
		writeFiles({
			root: start.workspace.workspace,
			files: {
				[`node_modules/${name}/package.json`]: `{ "name": "${name}", "version": "1.0.0" }\n`,
				[`node_modules/${name}/skills/shared/SKILL.md`]: '---\nname: shared\n---\n',
			},
		})
	vi.stubEnv('CLAUDECODE', '1')
	return start
}

/** The main checkout synced for the shared agents folder alone, no vendor anywhere. */
export function agentsOnlyNoVendor(): StartWorkspace {
	const start = createSkillsStart()
	syncMain({ start, agents: 'agents', vendor: undefined })
	return start
}

/** A dependency that no `node_modules` holds, under a claude host. */
export function missingDependency(): StartWorkspace {
	const start = createSkillsStart({
		files: {
			'package.json': '{ "name": "demo", "dependencies": { "absent-package": "1.0.0" } }\n',
		},
	})
	vi.stubEnv('CLAUDECODE', '1')
	return start
}

/** A synced copy of `dialecte-lot` committed with no manifest, which a sync would replace; claude synced in main. */
export function committedSkillCopy(): StartWorkspace {
	const start = createSkillsStart({
		files: {
			'.claude/skills/dialecte-lot/.dialecte-skill': '',
			'.claude/skills/dialecte-lot/SKILL.md': 'old\n',
		},
	})
	syncMain({ start, agents: 'claude', vendor: 'anthropic' })
	return start
}

/** A claude host, and a shared exclude file that holds the lot folder's line and cannot be written. */
export function readOnlyExclude(): StartWorkspace {
	const start = createSkillsStart()
	const exclude = join(start.repository, '.git', 'info', 'exclude')
	appendFileSync(exclude, '.dialecte/\n')
	chmodSync(exclude, 0o444)
	vi.stubEnv('CLAUDECODE', '1')
	return start
}

/** A station agent file of the user's own under a claude host. */
export function usersOwnAgent(): StartWorkspace {
	const start = createSkillsStart({ files: { '.claude/agents/dialecte-fixer.md': 'mine\n' } })
	vi.stubEnv('CLAUDECODE', '1')
	return start
}

/** A contributing project, a skill and a station agent of the user's own under shipped names. */
export function usersOwnSkillAndAgent(): StartWorkspace {
	const start = createSkillsStart({
		files: {
			'.claude/skills/dialecte-contributing/SKILL.md': 'mine\n',
			'.claude/agents/dialecte-fixer.md': 'mine too\n',
		},
	})
	syncMain({ start, agents: 'claude', vendor: 'anthropic' })
	editManifest({
		folder: start.repository,
		skillsFolder: '.claude/skills',
		change: (manifest) => ({ ...manifest, contributing: true }),
	})
	return start
}

/** A committed manifest listing a shipped skill and one no dependency ships, neither in the worktree. */
export function committedManifestTwoMissing(): StartWorkspace {
	const start = createSkillsStart({ files: { '.gitignore': '.claude/skills/dialecte-lot\n' } })
	syncMain({ start, agents: 'claude', vendor: 'openai' })
	editManifest({
		folder: start.repository,
		skillsFolder: '.claude/skills',
		change: (manifest) => ({ ...manifest, installed: ['dialecte-lot', 'gone-skill'] }),
	})
	commitForced({ folder: start.repository, paths: ['.claude/skills/.dialecte-skills.json'] })
	return start
}
