/** `readHooksFolder`: `core.hooksPath` is read as git reads a path, from the config git finds its hooks in. */
import { join } from 'node:path'

import { createProgramRepository, setConfig, writeFileAt } from './__tests__/fingerprint-kit.ts'
import { readHooksFolder } from './git-hooks.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

type Repository = ReturnType<typeof createProgramRepository>

function setHooksPath(params: { repository: Repository; value: string }): void {
	setConfig({ root: params.repository.root, key: 'core.hooksPath', value: params.value })
}

/** `GIT_CONFIG` names a file of the test's own holding another `core.hooksPath`. */
function nameAnotherConfig(repository: Repository): void {
	const file = join(repository.outside, 'other-config')
	writeFileAt({ file, text: `[core]\n\thooksPath = ${join(repository.outside, 'elsewhere')}\n` })
	vi.stubEnv('GIT_CONFIG', file)
}

const FOLDER_CASES = {
	'H1: a path from the home folder → both name the folder under HOME': {
		prepare: (repository: Repository) => setHooksPath({ repository, value: '~/hooks' }),
		expected: ({ home }: Repository) => ({
			configured: join(home, 'hooks'),
			folder: join(home, 'hooks'),
		}),
	},
	'H2: a relative path → the folder under the root, configured as written': {
		prepare: (repository: Repository) => setHooksPath({ repository, value: '.husky/_' }),
		expected: ({ root }: Repository) => ({
			configured: '.husky/_',
			folder: join(root, '.husky', '_'),
		}),
	},
	'H3: an absolute path → that path': {
		prepare: (repository: Repository) =>
			setHooksPath({ repository, value: join(repository.outside, 'hooks') }),
		expected: ({ outside }: Repository) => ({
			configured: join(outside, 'hooks'),
			folder: join(outside, 'hooks'),
		}),
	},
	"H4: unset → git's own hooks folder, nothing configured": {
		prepare: () => undefined,
		expected: ({ root }: Repository) => ({
			configured: undefined,
			folder: join(root, '.git', 'hooks'),
		}),
	},
	'H6: GIT_CONFIG names a file with another path → the path git finds its hooks by': {
		prepare: (repository: Repository) => {
			setHooksPath({ repository, value: '.husky/_' })
			nameAnotherConfig(repository)
		},
		expected: ({ root }: Repository) => ({
			configured: '.husky/_',
			folder: join(root, '.husky', '_'),
		}),
	},
}

describe('readHooksFolder', function hooksFolder() {
	it.each(Object.entries(FOLDER_CASES))('%s', function readsFolder(_name, testCase) {
		const repository = createProgramRepository()
		testCase.prepare(repository)

		const read = readHooksFolder(repository.root)

		expect(read).toEqual(testCase.expected(repository))
	})

	it('H5: the home of a user there is none of → throws', function refusesUnknownUser() {
		const repository = createProgramRepository()
		setHooksPath({ repository, value: '~nobody-of-this-name/hooks' })

		expect(() => readHooksFolder(repository.root)).toThrow(/nobody-of-this-name/)
	})
})
