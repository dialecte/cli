import { mkdirSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'

import {
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../../test/scratch-repository.ts'
import { skillTargetsOf } from './skill-targets.ts'

import { describe, expect, it } from 'vitest'

import type { SkillTarget } from './skill-targets.types.ts'

const MANIFEST = '.dialecte-skills.json'
const PACKAGE = { 'package.json': '{ "name": "app" }\n' }
const EMPTY_MANIFEST = '{ "installed": [] }\n'

type Given = { worktree: string; main: string; env: Record<string, string> }

/** A worktree that is its own main checkout, holding `files` uncommitted on top of a `package.json`. */
function single(params: { files: Record<string, string>; env: Record<string, string> }): Given {
	const worktree = createScratchRepository(PACKAGE)
	writeFiles({ root: worktree, files: params.files })
	return { worktree, main: worktree, env: params.env }
}

function commitAll(worktree: string): void {
	git({ root: worktree, args: ['add', '-A'] })
	git({ root: worktree, args: ['commit', '-q', '-m', 'chore: skills'] })
}

function managed(agent: string, folder: string): SkillTarget {
	return { agent, folder, kind: 'managed' }
}

const CLAUDE_HOST = { CLAUDECODE: '1' }

const rows: { name: string; given: () => Given; targets: SkillTarget[] }[] = [
	{
		name: 'a claude host and no manifest -> the claude folder, managed',
		given: () => single({ files: {}, env: CLAUDE_HOST }),
		targets: [managed('claude', '.claude/skills')],
	},
	{
		name: 'another host and no manifest -> the shared agents folder, managed',
		given: () => single({ files: {}, env: { COPILOT_CLI: '1' } }),
		targets: [managed('agents', '.agents/skills')],
	},
	{
		name: 'a manifest in the worktree alone -> its folder, managed',
		given: () => single({ files: { [`.agents/skills/${MANIFEST}`]: EMPTY_MANIFEST }, env: {} }),
		targets: [managed('agents', '.agents/skills')],
	},
	{
		name: 'a manifest in the main checkout alone -> its folder, managed',
		given: () => {
			const worktree = createScratchRepository(PACKAGE)
			const main = createScratchRepository(PACKAGE)
			writeFiles({ root: main, files: { [`.github/skills/${MANIFEST}`]: EMPTY_MANIFEST } })
			return { worktree, main, env: {} }
		},
		targets: [managed('copilot', '.github/skills')],
	},
	{
		name: 'a host, a manifest here and one in the main checkout -> all three, in the folders order',
		given: () => {
			const worktree = createScratchRepository(PACKAGE)
			const main = createScratchRepository(PACKAGE)
			writeFiles({ root: worktree, files: { [`.github/skills/${MANIFEST}`]: EMPTY_MANIFEST } })
			writeFiles({ root: main, files: { [`.claude/skills/${MANIFEST}`]: EMPTY_MANIFEST } })
			return { worktree, main, env: { COPILOT_CLI: '1' } }
		},
		targets: [
			managed('claude', '.claude/skills'),
			managed('copilot', '.github/skills'),
			managed('agents', '.agents/skills'),
		],
	},
	{
		name: 'no root package.json, a claude host and a manifest -> none',
		given: () => {
			const worktree = temporaryFolder('dialecte-no-package-')
			writeFiles({ root: worktree, files: { [`.claude/skills/${MANIFEST}`]: EMPTY_MANIFEST } })
			return { worktree, main: worktree, env: CLAUDE_HOST }
		},
		targets: [],
	},
	{
		name: 'the skills folder is a link inside the worktree -> link',
		given: () => {
			const given = single({ files: { [`team/${MANIFEST}`]: EMPTY_MANIFEST }, env: {} })
			mkdirSync(join(given.worktree, '.claude'))
			symlinkSync('../team', join(given.worktree, '.claude/skills'))
			return given
		},
		targets: [{ agent: 'claude', folder: '.claude/skills', kind: 'link' }],
	},
	{
		name: '.claude/agents is a link inside the worktree -> the claude folder is link',
		given: () => {
			const given = single({
				files: { 'team-agents/own.md': 'mine\n', [`.claude/skills/${MANIFEST}`]: EMPTY_MANIFEST },
				env: {},
			})
			symlinkSync('../team-agents', join(given.worktree, '.claude/agents'))
			return given
		},
		targets: [{ agent: 'claude', folder: '.claude/skills', kind: 'link' }],
	},
	{
		name: 'HEAD holds the manifest -> committed',
		given: () => {
			const given = single({
				files: { [`.claude/skills/${MANIFEST}`]: EMPTY_MANIFEST },
				env: {},
			})
			commitAll(given.worktree)
			return given
		},
		targets: [{ agent: 'claude', folder: '.claude/skills', kind: 'committed' }],
	},
	{
		name: 'HEAD holds a copy with its marker and no manifest -> committed',
		given: () => {
			const given = single({
				files: {
					'.claude/skills/dialecte-lot/SKILL.md': '---\n',
					'.claude/skills/dialecte-lot/.dialecte-skill': '@dialecte/cli\n',
				},
				env: CLAUDE_HOST,
			})
			commitAll(given.worktree)
			return given
		},
		targets: [{ agent: 'claude', folder: '.claude/skills', kind: 'committed' }],
	},
	{
		name: 'HEAD holds own skills without a marker and no manifest, a claude host -> managed',
		given: () => {
			const given = single({
				files: {
					'.claude/skills/mine/SKILL.md': '---\n',
					'.claude/skills/dialecte-lot/SKILL.md': '---\n',
				},
				env: CLAUDE_HOST,
			})
			commitAll(given.worktree)
			return given
		},
		targets: [managed('claude', '.claude/skills')],
	},
	{
		name: 'HEAD holds station agents beside an untracked claude manifest -> committed',
		given: () => {
			const given = single({
				files: { '.claude/agents/dialecte-searcher.md': '---\n' },
				env: {},
			})
			commitAll(given.worktree)
			writeFiles({
				root: given.worktree,
				files: {
					[`.claude/skills/${MANIFEST}`]:
						'{ "installed": [], "stationAgents": ["dialecte-searcher.md"] }\n',
				},
			})
			return given
		},
		targets: [{ agent: 'claude', folder: '.claude/skills', kind: 'committed' }],
	},
	{
		name: 'HEAD holds a listed skill as a link, the manifest untracked -> committed',
		given: () => {
			const given = single({ files: {}, env: {} })
			mkdirSync(join(given.worktree, '.claude/skills'), { recursive: true })
			symlinkSync('../../node_modules/x/skills/demo', join(given.worktree, '.claude/skills/demo'))
			commitAll(given.worktree)
			writeFiles({
				root: given.worktree,
				files: { [`.claude/skills/${MANIFEST}`]: '{ "installed": ["demo"] }\n' },
			})
			return given
		},
		targets: [{ agent: 'claude', folder: '.claude/skills', kind: 'committed' }],
	},
	{
		name: '.claude itself is a link inside the worktree -> link',
		given: () => {
			const given = single({ files: { [`team/skills/${MANIFEST}`]: EMPTY_MANIFEST }, env: {} })
			symlinkSync('team', join(given.worktree, '.claude'))
			return given
		},
		targets: [{ agent: 'claude', folder: '.claude/skills', kind: 'link' }],
	},
	{
		name: '.claude/agents is a link -> claude is link, the agents folder stays managed',
		given: () => {
			const given = single({
				files: {
					'team-agents/own.md': 'mine\n',
					[`.claude/skills/${MANIFEST}`]: EMPTY_MANIFEST,
					[`.agents/skills/${MANIFEST}`]: EMPTY_MANIFEST,
				},
				env: {},
			})
			symlinkSync('../team-agents', join(given.worktree, '.claude/agents'))
			return given
		},
		targets: [
			{ agent: 'claude', folder: '.claude/skills', kind: 'link' },
			managed('agents', '.agents/skills'),
		],
	},
]

describe('skillTargetsOf', () => {
	it.each(rows.map((row) => [row.name, row] as const))('%s', (_name, { given, targets }) => {
		const params = given()

		expect(() => skillTargetsOf(params)).not.toThrow()
		expect(skillTargetsOf(params)).toEqual(targets)
	})
})

/** The same worktree on a branch with no commit: its HEAD cannot be read. */
function unreadableHead(given: Given): Given {
	git({ root: given.worktree, args: ['symbolic-ref', 'HEAD', 'refs/heads/none'] })
	return given
}

describe('skillTargetsOf where HEAD cannot be read', () => {
	it('a candidate target -> throws the read that failed', () => {
		const params = unreadableHead(single({ files: {}, env: CLAUDE_HOST }))

		expect(() => skillTargetsOf(params)).toThrow(/^git [^\n]*\bHEAD\b/)
	})

	it('no candidate target -> none, HEAD never read', () => {
		const params = unreadableHead(single({ files: {}, env: {} }))

		expect(() => skillTargetsOf(params)).not.toThrow()
		expect(skillTargetsOf(params)).toEqual([])
	})
})
