import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { makeScratchFolder } from '../src/lib/scratch/make-scratch-folder.ts'

import { afterEach, beforeEach } from 'vitest'

import type { SkillSource } from '../src/lib/skills/sync-skills.types.ts'

// Importing this module gives the test file a fresh temporary root per test (hooks registered at import).

export let root: string

export function writeSkill(params: { folder: string; name: string }): void {
	mkdirSync(join(params.folder, params.name, 'evals', 'case'), { recursive: true })
	writeFileSync(join(params.folder, params.name, 'SKILL.md'), `---\nname: ${params.name}\n---\n`)
	writeFileSync(join(params.folder, params.name, 'evals', 'case', 'prompt.md'), 'x')
}

export function writePackage(params: { folder: string; json: object }): void {
	mkdirSync(params.folder, { recursive: true })
	writeFileSync(join(params.folder, 'package.json'), JSON.stringify(params.json))
}

export function coreSkill(): SkillSource[] {
	writeSkill({ folder: join(root, 'core/skills'), name: 'dialecte' })
	return [
		{
			name: 'dialecte',
			path: join(root, 'core/skills/dialecte'),
			origin: '@dialecte/core',
			kind: 'installed',
			audience: 'consumer',
		},
	]
}

beforeEach(() => {
	root = makeScratchFolder({ purpose: 'dialecte-skills-' })
})

afterEach(() => {
	rmSync(root, { recursive: true, force: true })
})
