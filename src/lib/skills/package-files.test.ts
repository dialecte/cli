import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

type PackageJson = {
	files: string[]
	dialecte: { gate: { fast: { name: string; run: string }[] } }
}

const REPOSITORY_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

function readPackageJson(): PackageJson {
	return JSON.parse(readFileSync(join(REPOSITORY_ROOT, 'package.json'), 'utf8')) as PackageJson
}

function skillPageExists(folder: string): boolean {
	return existsSync(join(REPOSITORY_ROOT, 'skills', folder, 'SKILL.md'))
}

function fastGateRun(stepName: string): string | undefined {
	return readPackageJson().dialecte.gate.fast.find((step) => step.name === stepName)?.run
}

describe('cli package skills', () => {
	it.each([
		[
			'the cli skills folder holds a SKILL.md for dialecte-lot',
			() => skillPageExists('dialecte-lot'),
			true,
		],
		[
			'the cli skills folder holds a SKILL.md for dialecte-contributing',
			() => skillPageExists('dialecte-contributing'),
			true,
		],
		[
			'the cli package files list ships the skills folder',
			() => readPackageJson().files.includes('skills'),
			true,
		],
		[
			'the cli package files list leaves out the evals folders after the skills entry',
			() => {
				const { files } = readPackageJson()
				return (
					files.indexOf('skills') >= 0 && files.indexOf('!skills/*/evals') > files.indexOf('skills')
				)
			},
			true,
		],
		[
			'the cli fast gate runs the skills check in a step named skills',
			() => fastGateRun('skills'),
			'node src/cli.ts skills check',
		],
	] as [string, () => unknown, unknown][])('%s', (_title, act, expected) => {
		expect(act()).toBe(expected)
	})
})
