/**
 * @guard
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { registryNames, withoutTargets } from '../../src/lib/command-map/public-names.ts'

import { describe, expect, it } from 'vitest'

const ROOT = join(import.meta.dirname, '..', '..')
const DOC_FOLDER = join(ROOT, 'doc')

/** The README and every Markdown file under `doc/` outside `doc/commands/`. */
function publicTextFiles(): string[] {
	const pages = readdirSync(DOC_FOLDER, { recursive: true, encoding: 'utf8' })
		.filter((file) => file.endsWith('.md') && !file.startsWith('commands'))
		.map((file) => join(DOC_FOLDER, file))
	return [join(ROOT, 'README.md'), ...pages]
}

describe('the public text', () => {
	it('the README and the hand-written pages → no vendor, model, host or agent name of the registries', () => {
		const names = registryNames()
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
