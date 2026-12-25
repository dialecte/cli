/**
 * A run whose step changes a linked `file:` dependency's folder while it runs leaves the tree where it was: it exits 0,
 * stores nothing, and says so in one line. (Contrib has no row: it never prints the line. Its release row refuses any
 * package that names a dependency by a local folder, so a contrib run cannot reach this case; only gate prints it.)
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import { WIRED_DEFAULT_SCRIPTS } from '../../test/rule-gaps-unwired.constants.ts'
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import { countingStep, createCounter, runGateIn } from '../../test/scratch-checks.ts'
import { initializeRepository, temporaryFolder } from '../../test/scratch-repository.ts'

import { describe, expect, it } from 'vitest'

/** The one line a run says when it stored nothing because a linked dependency changed under it. */
const NOT_STORED_LINE = 'not stored for reuse: a linked dependency changed while the steps ran'

/** The lines of `output` equal to the not-stored line. */
function notStoredLinesOf(output: string): string[] {
	return output.split('\n').filter((line) => line === NOT_STORED_LINE)
}

/** A linked dependency folder `../dep` beside `root`, holding a package file. */
function writeLinkedDependency(params: { root: string }): void {
	const dependency = join(dirname(params.root), 'dep')
	mkdirSync(dependency, { recursive: true })
	writeFileSync(join(dependency, 'package.json'), '{ "name": "dep" }\n')
}

/** A package whose one fast step changes its linked dependency's folder, and that folder beside it. */
function createLinkedPackage(): string {
	const step = countingStep({ counter: createCounter(), edits: '../dep/changed.js' })
	const container = temporaryFolder('dialecte-linked-')
	const root = initializeRepository({
		root: join(container, 'app'),
		files: {
			'package.json': `${JSON.stringify({
				name: 'demo',
				scripts: WIRED_DEFAULT_SCRIPTS,
				devDependencies: { dep: 'file:../dep' },
				dialecte: { gate: { fast: [step] } },
			})}\n`,
			'.gitignore': 'node_modules\n',
		},
	})
	writeLinkedDependency({ root })
	return root
}

describe('a run that stored nothing says so', { timeout: SCRATCH_REPOSITORY_TIMEOUT }, () => {
	it('gate --fast whose step changes a linked dependency folder only (draftCheckedRun) → exit 0 and the not-stored line, once', async () => {
		const root = createLinkedPackage()

		const result = await runGateIn({ cwd: root, argv: ['--fast'] })

		expect({ exitCode: result.exitCode, lines: notStoredLinesOf(result.output) }).toEqual({
			exitCode: 0,
			lines: [NOT_STORED_LINE],
		})
	})

	it('gate --fast --json whose step changes a linked dependency folder only → ok: true, stored: false, warnings holding the not-stored line alone', async () => {
		const root = createLinkedPackage()

		const result = await runGateIn({ cwd: root, argv: ['--fast', '--json'] })

		expect(JSON.parse(result.output)).toMatchObject({
			ok: true,
			stored: false,
			warnings: [NOT_STORED_LINE],
		})
	})
})
