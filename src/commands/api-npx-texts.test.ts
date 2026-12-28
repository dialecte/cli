/** The lines `api` prints that name an npx command. */
import { temporaryFolder, writeFiles } from '../../test/scratch-repository.ts'
import { runApi } from './api.ts'

import { describe, expect, it } from 'vitest'

const INDEX = {
	package: '@dialecte/core',
	methods: [
		{
			path: 'doc.query.getTree',
			root: 'q',
			otherRoutes: [],
			signature: '() => void',
			summary: 'Build a tree.',
			intents: ['read a subtree'],
		},
	],
}

/** A package depending on core, whose one installed index holds one method; its own source holds nothing. */
function lookupPackage(): string {
	const root = temporaryFolder('dialecte-api-npx-')
	writeFiles({
		root,
		files: {
			'package.json': JSON.stringify({
				name: 'scratch-pkg',
				dependencies: { '@dialecte/core': '1' },
			}),
			'src/a.ts': '/** Spins. */\nexport function spin(): void {}\n',
			'node_modules/@dialecte/core/package.json': JSON.stringify({ name: '@dialecte/core' }),
			'node_modules/@dialecte/core/skills/core/SKILL.md': '---\n',
			'node_modules/@dialecte/core/skills/core/references/api.json': JSON.stringify(INDEX),
		},
	})
	return root
}

describe('api names npx with --no-install', () => {
	const rows = [
		{
			title: 'find with no match → the members line',
			argv: ['find', 'zzzzz'],
			line: () =>
				'no method found for "zzzzz" in @dialecte/core: try other words, or `npx --no-install dialecte members <expression>` for the live types',
		},
		{
			title: 'show with no match → the find line',
			argv: ['show', 'no.such'],
			line: () =>
				'no method "no.such" in @dialecte/core: `npx --no-install dialecte api find "<what you need>"` lists the routes',
		},
		{
			title: 'show of a source function nobody declares → the source find line',
			argv: ['show', 'src/none.ts#nothing'],
			line: (root: string) =>
				`no source function "src/none.ts#nothing" in ${root}: \`npx --no-install dialecte api find --source "<what you need>"\` lists them`,
		},
	]
	for (const row of rows)
		it(row.title, () => {
			const root = lookupPackage()

			const result = runApi({ argv: row.argv, cwd: root })

			expect({
				exitCode: result.exitCode,
				lines: result.output.split('\n').filter((text) => text !== ''),
			}).toEqual({ exitCode: 1, lines: [row.line(root)] })
		})
})
