/** The rule table and the station lists: which commands each station runs without a person. */
import { STATIONS } from '../../../lib/stations/station-agents.constants.ts'
import {
	COMMAND_RULES,
	EDIT_INSPECT_RULES,
	INSPECT_RULES,
	STATION_COMMAND_RULES,
} from './command-rules.constants.ts'
import { RUNNABLE_STATIONS } from './station-run.constants.ts'

import { describe, expect, it } from 'vitest'

import type { CommandRule, CommandRuleId } from './command-rule.types.ts'
import type { RunnableStation } from './station-run.types.ts'

const SIX: CommandRuleId[] = ['pwd', 'ls', 'git-status', 'git-diff', 'git-log', 'git-show']
const TWO: CommandRuleId[] = ['pwd', 'ls']

describe('COMMAND_RULES: six rules, none loading a program through the worktree', () => {
	it('holds each id once, in the table order', () => {
		expect(COMMAND_RULES?.map((rule) => rule.id)).toEqual(SIX)
	})

	it.each<{ id: CommandRuleId; words: string[] }>([
		{ id: 'pwd', words: ['pwd'] },
		{ id: 'ls', words: ['ls'] },
		{ id: 'git-status', words: ['git', 'status'] },
		{ id: 'git-diff', words: ['git', 'diff'] },
		{ id: 'git-log', words: ['git', 'log'] },
		{ id: 'git-show', words: ['git', 'show'] },
	])('$id starts with its own words', ({ id, words }) => {
		expect(COMMAND_RULES?.find((rule) => rule.id === id)?.words).toEqual(words)
	})
})

const NONE = { kind: 'none', max: 0 } as const
const PATHS = { kind: 'path', max: 8 } as const
const REVISIONS = { kind: 'revision', max: 2 } as const

describe('COMMAND_RULES: each rule has its own flags, operands and spelling', () => {
	it.each<CommandRule>([
		{
			id: 'pwd',
			words: ['pwd'],
			spelling: 'pwd',
			flags: [],
			operands: { before: NONE },
		},
		{
			id: 'ls',
			words: ['ls'],
			spelling: 'ls [<path>]',
			flags: [{ name: '-1' }, { name: '-a' }, { name: '-l' }, { name: '-h' }],
			operands: { before: PATHS },
		},
		{
			id: 'git-status',
			words: ['git', 'status'],
			spelling: 'git status [-- <path>]',
			flags: [{ name: '--short' }, { name: '--branch' }, { name: '--porcelain' }],
			operands: { before: NONE, after: PATHS },
		},
		{
			id: 'git-diff',
			words: ['git', 'diff'],
			spelling: 'git diff [<rev> [<rev>]] [-- <path>]',
			flags: [
				{ name: '--stat' },
				{ name: '--numstat' },
				{ name: '--name-only' },
				{ name: '--name-status' },
				{ name: '--no-color' },
				{ name: '--cached' },
				{ name: '--check' },
				{ name: '--unified', value: 'int' },
				{ name: '--diff-filter', value: ['A', 'C', 'D', 'M', 'R', 'T', 'U', 'X', 'B'] },
			],
			operands: { before: REVISIONS, after: PATHS },
		},
		{
			id: 'git-log',
			words: ['git', 'log'],
			spelling: 'git log [--max-count=<n>] [<rev>] [-- <path>]',
			flags: [
				{ name: '--oneline' },
				{ name: '--stat' },
				{ name: '--name-only' },
				{ name: '--name-status' },
				{ name: '--no-color' },
				{ name: '-p' },
				{ name: '--max-count', value: 'int' },
			],
			operands: { before: REVISIONS, after: PATHS },
		},
		{
			id: 'git-show',
			words: ['git', 'show'],
			spelling: 'git show <rev>',
			flags: [{ name: '--stat' }, { name: '--name-only' }, { name: '--no-color' }],
			operands: { before: REVISIONS },
		},
	])('$id is exactly its row', (row) => {
		expect(COMMAND_RULES?.find((rule) => rule.id === row.id)).toEqual(row)
	})
})

describe('the two lists: each id once, no id outside the table', () => {
	it.each<{ name: string; list: () => readonly CommandRuleId[]; ids: CommandRuleId[] }>([
		{ name: 'the inspect list', list: () => INSPECT_RULES, ids: SIX },
		{ name: 'the edit inspect list', list: () => EDIT_INSPECT_RULES, ids: TWO },
	])('$name', ({ list, ids }) => {
		expect(list()).toEqual(ids)
	})
})

describe('STATION_COMMAND_RULES: one row per runnable station, by its access', () => {
	it('has a row for every runnable station and no other', () => {
		expect(Object.keys(STATION_COMMAND_RULES ?? {}).sort()).toEqual([...RUNNABLE_STATIONS].sort())
	})

	it.each<{ station: RunnableStation; ids: CommandRuleId[] }>([
		{ station: 'test-writer', ids: TWO },
		{ station: 'test-reviewer', ids: SIX },
		{ station: 'implementer', ids: TWO },
		{ station: 'reviewer', ids: SIX },
		{ station: 'independent-reviewer', ids: SIX },
		{ station: 'fixer', ids: TWO },
	])('$station', ({ station, ids }) => {
		expect(STATION_COMMAND_RULES?.[station]).toEqual(ids)
	})

	it.each(RUNNABLE_STATIONS.map((station) => ({ station })))(
		'$station lists what its access in the station definitions says',
		({ station }) => {
			const access = STATIONS.find((definition) => definition.name === station)?.access

			expect(access).toBeDefined()
			expect(STATION_COMMAND_RULES?.[station]).toEqual(access === 'edit' ? TWO : SIX)
		},
	)
})
