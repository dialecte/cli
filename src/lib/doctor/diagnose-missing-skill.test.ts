/** `dialecte doctor` on a synced skill that is no longer on the disk. */
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { diagnose } from './diagnose.ts'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { DoctorLine } from './doctor.types.ts'

const SKILL_FOLDER = '.claude/skills/dialecte'
const MANIFEST = '.claude/skills/.dialecte-skills.json'
const SKILL_FILE = `${SKILL_FOLDER}/SKILL.md`

let app: string

function write(path: string, content: string): void {
	mkdirSync(dirname(join(app, path)), { recursive: true })
	writeFileSync(join(app, path), content)
}

function skillLines(): DoctorLine[] {
	return diagnose({ cwd: app, dialecteRoot: undefined, cliVersion: '0.2.0' }).filter(
		(line) => line.subject === 'skills',
	)
}

beforeEach(function installAndSyncOneSkill() {
	app = mkdtempSync(join(tmpdir(), 'dialecte-cli-doctor-gone-'))
	write(
		'package.json',
		JSON.stringify({ name: 'app', dependencies: { '@dialecte/core': '1.0.0' } }),
	)
	write(
		'node_modules/@dialecte/core/package.json',
		JSON.stringify({ name: '@dialecte/core', version: '1.0.0' }),
	)
	write('node_modules/@dialecte/core/skills/dialecte/SKILL.md', '---\n')
	write(SKILL_FILE, '---\n')
	write(`${SKILL_FOLDER}/.dialecte-skill`, '@dialecte/core\n')
	write(
		MANIFEST,
		JSON.stringify({
			installed: ['dialecte'],
			versions: {
				dialecte: { package: '@dialecte/core', version: '1.0.0', kind: 'installed' },
			},
		}),
	)
})

afterEach(function removeApp() {
	rmSync(app, { recursive: true, force: true })
})

const LACKING: DoctorLine = {
	status: 'warning',
	subject: 'skills',
	detail: '.claude/skills lacks dialecte',
	fix: 'npx --no-install dialecte skills sync',
}

const IN_SYNC: DoctorLine = {
	status: 'ok',
	subject: 'skills',
	detail: '.claude/skills in sync with node_modules',
}

const rows: { name: string; change: () => void; lines: DoctorLine[] }[] = [
	{
		name: 'a listed copy gone from the disk -> lacking',
		change: () => rmSync(join(app, SKILL_FOLDER), { recursive: true }),
		lines: [LACKING],
	},
	{
		name: 'a listed copy, its folder without SKILL.md, with its marker -> lacking',
		change: () => rmSync(join(app, SKILL_FILE)),
		lines: [LACKING],
	},
	{
		name: 'a listed copy present -> in sync',
		change: () => undefined,
		lines: [IN_SYNC],
	},
	{
		name: "a user's own folder without SKILL.md and without a marker -> in sync, as today",
		change: () => {
			rmSync(join(app, SKILL_FILE))
			rmSync(join(app, `${SKILL_FOLDER}/.dialecte-skill`))
		},
		lines: [IN_SYNC],
	},
	{
		name: 'a link that dangles -> stale, as today',
		change: () => {
			rmSync(join(app, SKILL_FOLDER), { recursive: true })
			symlinkSync('../../gone', join(app, SKILL_FOLDER))
		},
		lines: [
			{
				status: 'warning',
				subject: 'skills',
				detail: '.claude/skills holds dialecte is a dangling link',
				fix: 'npx --no-install dialecte skills sync',
			},
		],
	},
]

describe('diagnose a synced skill on the disk', () => {
	it.each(rows.map((row) => [row.name, row] as const))('%s', (_name, { change, lines }) => {
		change()

		expect(skillLines()).toEqual(lines)
	})
})
