/**
 * `lot close` and what a sync wrote in a lot's worktree: an ignored path a manifest owns goes with the worktree, though
 * the main checkout holds other bytes or none; anything no manifest owns keeps it.
 */
import {
	appendFileSync,
	existsSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from 'node:fs'
import { join } from 'node:path'

import { createBriefWorkspace } from '../../test/brief-workspace.ts'
import { closing, createClosableHandover } from '../../test/lot-close-final-record.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { editManifest } from '../../test/skills-station-lot.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { runSync } from './skills.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ClosableHandover } from '../../test/lot-close-final-record.types.ts'
import type { VendorId } from '../lib/models/model-tiers.types.ts'

/**
 * A committed hand-over of a worktree of a package depending on `a`, which ships the skills `dialecte-lot` and `extra`;
 * the repository tracks a file of its own in the claude skills folder.
 */
function createSkillsHandover(): ClosableHandover {
	const workspace = createBriefWorkspace()
	writeFiles({
		root: workspace.repository,
		files: {
			'package.json': '{ "name": "demo", "dependencies": { "a": "1.0.0" } }\n',
			'.claude/skills/team.md': 'team\n',
		},
	})
	git({ root: workspace.repository, args: ['add', '-A'] })
	git({ root: workspace.repository, args: ['commit', '-q', '-m', 'chore: package'] })
	writeFiles({
		root: workspace.workspace,
		files: {
			'node_modules/a/package.json': '{ "name": "a", "version": "1.0.0" }\n',
			'node_modules/a/skills/dialecte-lot/SKILL.md': '---\nname: dialecte-lot\n---\n',
			'node_modules/a/skills/extra/SKILL.md': '---\nname: extra\n---\n',
		},
	})
	return createClosableHandover({ index: '0001', tail: 'x', place: 'outside', workspace })
}

function sync(params: { folder: string; agents: string; vendor?: VendorId; copy?: boolean }): void {
	runSync({
		argv: [
			'--agent',
			params.agents,
			'--no-agents-file',
			...(params.copy === true ? ['--copy'] : []),
		],
		cwd: params.folder,
		vendor: params.vendor,
	})
}

/** Files of the user's own in the worktree, ignored through the shared exclude file. */
function writeIgnored(params: { lot: ClosableHandover; files: Record<string, string> }): void {
	ignore({ lot: params.lot, paths: Object.keys(params.files) })
	writeFiles({ root: params.lot.worktree, files: params.files })
}

function ignore(params: { lot: ClosableHandover; paths: string[] }): void {
	appendFileSync(
		join(params.lot.workspace.repository, '.git', 'info', 'exclude'),
		params.paths.map((path) => `/${path}\n`).join(''),
	)
}

/** A folder outside the worktree, holding `files`; its path. */
function writeOutside(params: { lot: ClosableHandover; files: Record<string, string> }): string {
	const folder = join(params.lot.workspace.workspace, 'own')
	writeFiles({ root: folder, files: params.files })
	return folder
}

function closeOf(lot: ClosableHandover) {
	const { exitCode, outcomes } = closing({ workspace: lot.workspace, names: [lot.handover] })
	return { exitCode, outcomes, stays: existsSync(lot.worktree) }
}

describe(
	'lot close: what a sync wrote goes with the worktree',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		afterEach(function restoreEnvironment() {
			vi.unstubAllEnvs()
		})

		it('copies and station agents of both targets, the main checkout synced for another vendor → closed', () => {
			const lot = createSkillsHandover()
			sync({ folder: lot.workspace.repository, agents: 'claude', vendor: 'openai' })
			sync({ folder: lot.worktree, agents: 'claude,agents', vendor: 'anthropic', copy: true })

			expect(closeOf(lot)).toEqual({
				exitCode: 0,
				outcomes: [{ handover: lot.handover, closed: true }],
				stays: false,
			})
		})

		it('a copy and a station agent edited by hand → closed, as the next sync would replace them', () => {
			const lot = createSkillsHandover()
			sync({ folder: lot.worktree, agents: 'claude', vendor: 'anthropic', copy: true })
			writeFileSync(join(lot.worktree, '.claude/skills/extra/SKILL.md'), 'edited\n')
			writeFileSync(join(lot.worktree, '.claude/agents/dialecte-reviewer.md'), 'edited\n')

			expect(closeOf(lot)).toEqual({
				exitCode: 0,
				outcomes: [{ handover: lot.handover, closed: true }],
				stays: false,
			})
		})

		it('a file of the user’s own added inside a listed copy → closed, gone with the copy', () => {
			const lot = createSkillsHandover()
			sync({ folder: lot.worktree, agents: 'claude', vendor: 'anthropic', copy: true })
			writeFileSync(join(lot.worktree, '.claude/skills/extra/mine.md'), 'mine\n')

			expect(closeOf(lot)).toEqual({
				exitCode: 0,
				outcomes: [{ handover: lot.handover, closed: true }],
				stays: false,
			})
		})

		it('links to a dependency’s skills → closed, the skills they point to untouched', () => {
			const lot = createSkillsHandover()
			sync({ folder: lot.worktree, agents: 'claude,agents', vendor: 'anthropic' })

			expect({
				...closeOf(lot),
				source: readFileSync(
					join(lot.workspace.workspace, 'node_modules/a/skills/extra/SKILL.md'),
					'utf8',
				),
			}).toEqual({
				exitCode: 0,
				outcomes: [{ handover: lot.handover, closed: true }],
				stays: false,
				source: '---\nname: extra\n---\n',
			})
		})
	},
)

describe(
	'lot close: what no manifest owns keeps the worktree',
	{ timeout: STORE_CASE_TIMEOUT },
	() => {
		afterEach(function restoreEnvironment() {
			vi.unstubAllEnvs()
		})

		it.each([
			{
				name: 'a skill of the user’s own beside the synced ones',
				arrange(lot: ClosableHandover) {
					writeIgnored({ lot, files: { '.claude/skills/mine/SKILL.md': 'mine\n' } })
				},
				kept: 'ignored files git worktree remove would delete: .claude/skills/mine/SKILL.md',
			},
			{
				name: 'files of the user’s own beside the manifest and the station agents',
				arrange(lot: ClosableHandover) {
					writeIgnored({
						lot,
						files: { '.claude/skills/notes.md': 'mine\n', '.claude/agents/mine.md': 'mine\n' },
					})
				},
				kept: 'ignored files git worktree remove would delete: .claude/agents/mine.md, .claude/skills/notes.md',
			},
			{
				name: 'a copy carrying the marker that no manifest lists',
				arrange(lot: ClosableHandover) {
					writeIgnored({
						lot,
						files: {
							'.claude/skills/old/.dialecte-skill': 'a\n',
							'.claude/skills/old/SKILL.md': 'old\n',
						},
					})
				},
				kept: 'ignored files git worktree remove would delete: .claude/skills/old/.dialecte-skill, .claude/skills/old/SKILL.md',
			},
			{
				name: 'a plain folder under a listed name, without the marker',
				arrange(lot: ClosableHandover) {
					rmSync(join(lot.worktree, '.claude/skills/extra'), { recursive: true })
					writeIgnored({ lot, files: { '.claude/skills/extra/SKILL.md': 'mine\n' } })
				},
				kept: 'ignored files git worktree remove would delete: .claude/skills/extra/SKILL.md',
			},
			{
				name: 'a link of the user’s own beside the synced ones',
				arrange(lot: ClosableHandover) {
					const own = writeOutside({ lot, files: { 'SKILL.md': 'mine\n' } })
					ignore({ lot, paths: ['.claude/skills/shortcut'] })
					symlinkSync(own, join(lot.worktree, '.claude/skills/shortcut'))
				},
				kept: 'ignored files git worktree remove would delete: .claude/skills/shortcut',
			},
			{
				name: 'a skills folder that is a link to a folder with a manifest',
				arrange(lot: ClosableHandover) {
					const own = writeOutside({
						lot,
						files: { '.dialecte-skills.json': '{ "installed": ["extra"] }\n' },
					})
					rmSync(join(lot.worktree, '.agents/skills'), { recursive: true })
					ignore({ lot, paths: ['.agents/skills'] })
					symlinkSync(own, join(lot.worktree, '.agents/skills'))
				},
				kept: 'ignored files git worktree remove would delete: .agents/skills',
			},
			{
				name: 'a manifest that does not read, its entries with it',
				arrange(lot: ClosableHandover) {
					writeFileSync(join(lot.worktree, '.agents/skills/.dialecte-skills.json'), '{\n')
				},
				kept: 'ignored files git worktree remove would delete: .agents/skills/.dialecte-skills.json, .agents/skills/dialecte-lot, .agents/skills/extra',
			},
			{
				name: 'a file listed as a station agent under a name no sync writes',
				arrange(lot: ClosableHandover) {
					writeIgnored({ lot, files: { '.claude/agents/mine.md': 'mine\n' } })
					editManifest({
						folder: lot.worktree,
						skillsFolder: '.claude/skills',
						change: (manifest) => ({
							...manifest,
							stationAgents: [...(manifest.stationAgents as string[]), 'mine.md'],
						}),
					})
				},
				kept: 'ignored files git worktree remove would delete: .claude/agents/mine.md',
			},
			{
				name: 'an unlisted file under a station agent’s kind of name',
				arrange(lot: ClosableHandover) {
					writeIgnored({ lot, files: { '.claude/agents/dialecte-mine.md': 'mine\n' } })
				},
				kept: 'ignored files git worktree remove would delete: .claude/agents/dialecte-mine.md',
			},
			{
				name: 'entries whose names only begin like a listed one',
				arrange(lot: ClosableHandover) {
					writeIgnored({
						lot,
						files: {
							'.claude/skills/extra-mine/SKILL.md': 'mine\n',
							'.claude/skills/extra.md': 'mine\n',
						},
					})
				},
				kept: 'ignored files git worktree remove would delete: .claude/skills/extra-mine/SKILL.md, .claude/skills/extra.md',
			},
			{
				name: 'a link of the user’s own under a name only the other manifest lists',
				arrange(lot: ClosableHandover) {
					const own = writeOutside({ lot, files: { 'SKILL.md': 'mine\n' } })
					rmSync(join(lot.worktree, '.claude/skills/extra'))
					symlinkSync(own, join(lot.worktree, '.claude/skills/extra'))
					editManifest({
						folder: lot.worktree,
						skillsFolder: '.claude/skills',
						change: (manifest) => ({ ...manifest, installed: ['dialecte-lot'] }),
					})
				},
				kept: 'ignored files git worktree remove would delete: .claude/skills/extra',
			},
			{
				name: 'a folder in place of a listed station agent',
				arrange(lot: ClosableHandover) {
					rmSync(join(lot.worktree, '.claude/agents/dialecte-reviewer.md'))
					writeIgnored({
						lot,
						files: { '.claude/agents/dialecte-reviewer.md/notes.md': 'mine\n' },
					})
				},
				kept: 'ignored files git worktree remove would delete: .claude/agents/dialecte-reviewer.md/notes.md',
			},
			{
				name: 'a claude manifest that does not read, its skills and station agents with it',
				arrange(lot: ClosableHandover) {
					writeFileSync(join(lot.worktree, '.claude/skills/.dialecte-skills.json'), '{\n')
				},
				kept: '14 ignored files git worktree remove would delete, first: .claude/agents/dialecte-eval-runner.md, .claude/agents/dialecte-fixer.md, .claude/agents/dialecte-grader.md',
			},
		])('$name → kept, that alone named', ({ arrange, kept }) => {
			const lot = createSkillsHandover()
			sync({ folder: lot.worktree, agents: 'claude,agents', vendor: 'anthropic' })
			arrange(lot)

			expect(closeOf(lot)).toEqual({
				exitCode: 1,
				outcomes: [{ handover: lot.handover, kept, keepKind: 'files' }],
				stays: true,
			})
		})

		it('a tracked file of a synced folder changed by hand → kept as uncommitted files alone', () => {
			const lot = createSkillsHandover()
			sync({ folder: lot.worktree, agents: 'claude', vendor: 'anthropic' })
			writeFileSync(join(lot.worktree, '.claude/skills/team.md'), 'changed\n')

			expect(closeOf(lot)).toEqual({
				exitCode: 1,
				outcomes: [
					{
						handover: lot.handover,
						kept: `dirty: 1 path(s) git status lists in ${lot.worktree}`,
						keepKind: 'ownFiles',
					},
				],
				stays: true,
			})
		})
	},
)
