/** `dialecte gate` and its commit hook on a package.json that cannot be read: refused naming the file, no step run. */
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import {
	countingStep,
	countRuns,
	createCounter,
	createGatePackage,
	runGateIn,
} from '../../test/scratch-checks.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'

import { describe, expect, it } from 'vitest'

describe(
	'gate on a package.json that cannot be read',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it.each([
			['--fast', 'no JSON', '{ not json\n', 'it is not JSON', 2],
			['--fast', 'a list', '[]\n', 'it is no JSON object', 2],
			['--hook', 'no JSON', '{ not json\n', 'it is not JSON', 1],
			['--hook', 'a list', '[]\n', 'it is no JSON object', 1],
		])(
			'gate %s, a package.json holding %s -> refused naming the file, no step run',
			async (mode, _name, text, words, exitCode) => {
				const counter = createCounter()
				const step = countingStep({ counter })
				const root = createGatePackage({ fast: [step], full: [step] })
				writeFiles({ root, files: { 'package.json': text } })
				git({ root, args: ['add', '-A'] })

				await expect(runGateIn({ cwd: root, argv: [mode] })).resolves.toEqual({
					exitCode,
					output: `gate: ${root}/package.json cannot be read: ${words}; fix it, then run the command again`,
				})
				expect(countRuns(counter)).toBe(0)
			},
		)
	},
)
