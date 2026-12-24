import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { diagnose } from '../lib/doctor/diagnose.ts'
import { runSync } from './skills.ts'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const CLI = '@dialecte/cli'
const SKILL = 'dialecte-lot'
const SYNC_ARGV = ['--agent', 'claude', '--no-agents-file', '--no-session-check']

let parent: string

beforeEach(() => {
	parent = realpathSync(mkdtempSync(join(tmpdir(), 'dialecte-cli-origin-chain-')))
})

afterEach(() => {
	rmSync(parent, { recursive: true, force: true })
})

function write(path: string, content: string): void {
	mkdirSync(dirname(join(parent, path)), { recursive: true })
	writeFileSync(join(parent, path), content)
}

describe('skills sync --from a workspace --copy, then doctor', () => {
	it('the copy of the workspace cli (older than the installed cli) -> no skills warning', () => {
		write('project/package.json', JSON.stringify({ dependencies: { [CLI]: '1.0.0' } }))
		write(
			'project/node_modules/@dialecte/cli/package.json',
			JSON.stringify({ name: CLI, version: '1.0.0' }),
		)
		write(
			`project/node_modules/@dialecte/cli/skills/${SKILL}/SKILL.md`,
			`---\nname: ${SKILL}\n---\n`,
		)
		write('workspace/cli/package.json', JSON.stringify({ name: CLI, version: '0.0.1' }))
		write(
			`workspace/cli/skills/${SKILL}/SKILL.md`,
			`---\nname: ${SKILL}\ndescription: Use it.\n---\n`,
		)
		const cwd = join(parent, 'project')

		runSync({ argv: [...SYNC_ARGV, '--from', join(parent, 'workspace'), '--copy'], cwd })

		expect({
			warnings: diagnose({ cwd, dialecteRoot: undefined, cliVersion: '1.0.0' }).filter(
				(line) => line.subject === 'skills' && line.status === 'warning',
			),
			recordedKind: JSON.parse(
				readFileSync(join(cwd, '.claude/skills/.dialecte-skills.json'), 'utf8'),
			).versions[SKILL].kind,
		}).toEqual({ warnings: [], recordedKind: 'workspace' })
	})
})
