import { mkdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

import { makeScratchFolder } from '../src/lib/scratch/make-scratch-folder.ts'
import { discoverSkillSources } from '../src/lib/skills/sync-skills.ts'

import { afterEach, beforeEach } from 'vitest'

import type { DiscoveredSkillSources } from '../src/lib/skills/sync-skills.types.ts'
import type { Discovered, DiscoverCase } from './sync-skills-sources-fixtures.types.ts'

// Importing this module gives the test file a fresh temporary root per test (hooks registered at import).
// Disk reads are tiny (a handful of temporary folders): no timeout constant needed.

let root: string

beforeEach(() => {
	root = realpathSync(makeScratchFolder({ purpose: 'dialecte-skill-sources-' }))
})

afterEach(() => {
	rmSync(root, { recursive: true, force: true })
})

export function build(testCase: DiscoverCase): void {
	for (const spec of testCase.packages) {
		const folder = join(root, spec.folder)
		mkdirSync(folder, { recursive: true })
		const manifest = {
			...(spec.name === undefined ? {} : { name: spec.name }),
			dependencies: Object.fromEntries((spec.dependencies ?? []).map((name) => [name, '1'])),
		}
		if (spec.name !== undefined || spec.dependencies !== undefined)
			writeFileSync(join(folder, 'package.json'), JSON.stringify(manifest))
		for (const skill of spec.skills ?? []) {
			mkdirSync(join(folder, 'skills', skill), { recursive: true })
			writeFileSync(join(folder, 'skills', skill, 'SKILL.md'), `---\nname: ${skill}\n---\n`)
		}
	}
	for (const [link, target] of testCase.links ?? [])
		symlinkSync(join(root, target), join(root, link))
}

export function discover(testCase: DiscoverCase): DiscoveredSkillSources {
	return discoverSkillSources({
		cwd: join(root, testCase.cwd),
		...(testCase.from === undefined ? {} : { from: join(root, testCase.from) }),
		...(testCase.running === undefined ? {} : { runningPackage: join(root, testCase.running) }),
	})
}

/** A discovery that throws is described by its message, so an unexpected throw is an assertion failure. */
export function attemptDiscover(testCase: DiscoverCase): Discovered | { error: string } {
	try {
		return describeDiscovered(discover(testCase))
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error)
		return { error: message.replaceAll(`${root}/`, '') }
	}
}

export function describeDiscovered(discovered: DiscoveredSkillSources): Discovered {
	return {
		sources: discovered.sources
			.map((source) => `${source.name} <- ${source.origin} (${relative(root, source.path)})`)
			.sort(),
		missingDependencies: discovered.missingDependencies,
		ignored: [...discovered.ignored].sort((left, right) =>
			`${left.name} ${left.origin}`.localeCompare(`${right.name} ${right.origin}`),
		),
		fromRunningPackage: [...discovered.fromRunningPackage].sort(),
	}
}
