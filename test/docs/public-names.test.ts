import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { HOST_VENDOR_NAMES } from '../../src/lib/host/host.constants.ts'
import {
	MODEL_TIERS,
	VENDOR_HOSTS,
	VENDOR_IDS,
} from '../../src/lib/models/model-tiers.constants.ts'
import { AGENT_SKILL_FOLDERS } from '../../src/lib/skills/sync-skills.constants.ts'
import { CLAUDE_MODEL_ALIASES } from '../../src/lib/stations/station-agents.constants.ts'

import { describe, expect, it } from 'vitest'

const ROOT = join(import.meta.dirname, '..', '..')
const DOC_FOLDER = join(ROOT, 'doc')
const NO_NAME_MODEL = 'the current flagship'
const SHARED_SKILLS_KEY = 'agents'

/** The names the public text must not hold, read from the registries: lowercase, without duplicates. */
function forbiddenNames(): string[] {
	const models = Object.values(MODEL_TIERS.vendors)
		.flatMap((vendor) => Object.values(vendor.tiers))
		.map((tier) => tier.model)
		.filter((model) => model !== NO_NAME_MODEL)
	const names = [
		...VENDOR_IDS,
		...models,
		...models.filter((model) => model.includes(' ')).map((model) => model.split(' ')[0]),
		...CLAUDE_MODEL_ALIASES,
		...VENDOR_HOSTS.map((host) => host.agent),
		...VENDOR_HOSTS.filter((host) => host.agent.includes('-')).map(
			(host) => host.agent.split('-')[0],
		),
		...Object.keys(AGENT_SKILL_FOLDERS).filter((key) => key !== SHARED_SKILLS_KEY),
		...HOST_VENDOR_NAMES,
	]
	return [...new Set(names.map((name) => name.toLowerCase()))]
}

/** The README and every Markdown file under `doc/` outside `doc/commands/`. */
function publicTextFiles(): string[] {
	const pages = readdirSync(DOC_FOLDER, { recursive: true, encoding: 'utf8' })
		.filter((file) => file.endsWith('.md') && !file.startsWith('commands'))
		.map((file) => join(DOC_FOLDER, file))
	return [join(ROOT, 'README.md'), ...pages]
}

/** The text with its link targets and bare URLs left out; code spans stay. */
function withoutTargets(text: string): string {
	return text.replace(/\]\([^)]*\)/g, ']()').replace(/https?:\/\/\S+/g, '')
}

describe('the public text', () => {
	it('the README and the hand-written pages → no vendor, model, host or agent name of the registries', () => {
		const names = forbiddenNames()
		const files = publicTextFiles()
		const hits = files.flatMap((file) => {
			const text = withoutTargets(readFileSync(file, 'utf8'))
			return names
				.filter((name) =>
					new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text),
				)
				.map((name) => `${file.slice(ROOT.length + 1)}: ${name}`)
		})

		expect({ readsReadme: files[0]?.endsWith('README.md'), names: names.length > 0, hits }).toEqual(
			{
				readsReadme: true,
				names: true,
				hits: [],
			},
		)
	})
})
