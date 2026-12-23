/** Every refusal of `dialecte config set` with a word in the value: exit 2, and the word on no line, warning, stderr text or thrown name. */
import { chmodSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { git, temporaryFolder } from '../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { createSetWorkspace } from './__tests__/config-call.ts'
import { SECRET_WORD } from './__tests__/config-set-private-call.constants.ts'
import { capturedSetOf, leaksWord } from './__tests__/config-set-private-call.ts'

import { describe, expect, it } from 'vitest'

import type { CapturedSet } from './__tests__/config-set-private-call.types.ts'

const CANNOT_WRITE_HERE = process.platform === 'win32' || process.getuid?.() === 0

/** What a refusal must be: exit 2, no throw, no warning, no stderr, the word nowhere. */
function silentRefusalOf(captured: CapturedSet): unknown {
	return {
		thrown: captured.thrown,
		exitCode: captured.answer?.exitCode,
		warnings: captured.warnings,
		stderr: captured.stderr,
		leak: leaksWord({ captured, word: SECRET_WORD }),
	}
}

const SILENT = { thrown: null, exitCode: 2, warnings: [], stderr: [], leak: false }

describe('config set, a refusal with a word in the value', { timeout: STORE_CASE_TIMEOUT }, () => {
	const REFUSALS: { name: string; argv: string[]; local?: string }[] = [
		{ name: '--project', argv: ['set', 'editor', SECRET_WORD, '--project'] },
		{ name: '--personal', argv: ['set', 'editor', SECRET_WORD, '--personal'] },
		{ name: '--repo', argv: ['set', 'editor', SECRET_WORD, '--repo'] },
		{ name: '--json', argv: ['set', 'editor', SECRET_WORD, '--json'] },
		{ name: 'a project key', argv: ['set', 'baseBranch', SECRET_WORD] },
		{
			name: 'a policy key',
			argv: ['set', 'hotFileOwners', `{"a/**":{"owner":"${SECRET_WORD}"}}`],
		},
		{ name: 'forbiddenWords', argv: ['set', 'forbiddenWords', `["${SECRET_WORD}"]`] },
		{ name: 'consumerNames', argv: ['set', 'consumerNames', `["${SECRET_WORD}"]`] },
		{ name: 'corpora', argv: ['set', 'corpora', `{"${SECRET_WORD}":{"xsd":"a"}}`] },
		{ name: 'an unknown key', argv: ['set', 'nope', SECRET_WORD] },
		{
			name: 'a local file with schema 2',
			argv: ['set', 'editor', SECRET_WORD],
			local: 'schema: 2\n',
		},
		{
			name: 'a local file that is no mapping',
			argv: ['set', 'editor', SECRET_WORD],
			local: '- a\n',
		},
		{
			name: 'a local file that is no YAML',
			argv: ['set', 'editor', SECRET_WORD],
			local: 'editor: [x\n',
		},
	]

	it.each(REFUSALS)('$name → exit 2, the word nowhere', async ({ argv, local }) => {
		const workspace = createSetWorkspace({ local })

		const captured = await capturedSetOf({ workspace, argv })

		expect(silentRefusalOf(captured)).toEqual(SILENT)
	})

	it('outside any repository → exit 2, the word nowhere', async () => {
		const workspace = createSetWorkspace({ ignored: false })
		const cwd = temporaryFolder('dialecte-no-checkout-')

		const captured = await capturedSetOf({ workspace, argv: ['set', 'editor', SECRET_WORD], cwd })

		expect(silentRefusalOf(captured)).toEqual(SILENT)
	})

	it('a repository whose git folder is separate → exit 2, the word nowhere', async () => {
		const workspace = createSetWorkspace({ ignored: false })
		const checkout = temporaryFolder('dialecte-separate-checkout-')
		const gitFolder = join(temporaryFolder('dialecte-separate-git-'), 'git-folder')
		// dialecte-allow raw-git-repository: a repository whose git folder is elsewhere, which no scratch helper makes
		git({ root: checkout, args: ['init', '-q', '--separate-git-dir', gitFolder, checkout] })

		const captured = await capturedSetOf({
			workspace,
			argv: ['set', 'editor', SECRET_WORD],
			cwd: checkout,
		})

		expect(silentRefusalOf(captured)).toEqual(SILENT)
	})

	it('a .git file naming a missing folder → exit 2, the word nowhere', async () => {
		const workspace = createSetWorkspace({ ignored: false })
		const cwd = temporaryFolder('dialecte-broken-git-')
		writeFileSync(join(cwd, '.git'), `gitdir: ${join(cwd, 'missing-git-folder')}\n`)

		const captured = await capturedSetOf({ workspace, argv: ['set', 'editor', SECRET_WORD], cwd })

		expect(silentRefusalOf(captured)).toEqual(SILENT)
	})

	it.skipIf(CANNOT_WRITE_HERE)('a read-only checkout top → exit 2, the word nowhere', async () => {
		const workspace = createSetWorkspace()
		chmodSync(workspace.root, 0o555)
		try {
			const captured = await capturedSetOf({ workspace, argv: ['set', 'editor', SECRET_WORD] })

			expect(silentRefusalOf(captured)).toEqual(SILENT)
		} finally {
			chmodSync(workspace.root, 0o755)
		}
	})
})
