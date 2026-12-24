/**
 * `contrib` answering a step from a green gate record: the row names the command of the record that answered it, a
 * `gate --release` record included (never a fixed `gate --full`).
 */
import { SCRATCH_REPOSITORY_TIMEOUT } from '../../test/scratch-checks.constants.ts'
import { countRuns, createCounter, runGateIn } from '../../test/scratch-checks.ts'
import { parseContribJson, runContribIn, scopedContribPackage } from '../../test/scratch-contrib.ts'

import { describe, expect, it } from 'vitest'

describe(
	'contrib: the reuse row names the mode of the record that answered',
	{ timeout: SCRATCH_REPOSITORY_TIMEOUT },
	() => {
		it.each([
			{
				title: 'C1: only a gate --release record',
				gateArgv: ['--release'],
				command: 'gate --release',
			},
			{
				title: 'C2: a gate --full record',
				gateArgv: ['--full'],
				command: 'gate --full',
			},
		])(
			'$title → the docs row reads "reused from $command at <at>", the step not run again',
			async ({ gateArgv, command }) => {
				const docsCounter = createCounter()
				const { root } = scopedContribPackage({ docsCounter })
				const gate = await runGateIn({ cwd: root, argv: gateArgv })
				expect(gate.exitCode).toBe(0)

				const result = await runContribIn({ cwd: root, argv: ['--json'] })

				expect(result.exitCode).toBe(0)
				expect(parseContribJson(result.output).rows).toContainEqual({
					name: 'docs',
					status: 'passed',
					detail: expect.stringMatching(new RegExp(`^reused from ${command} at \\S+`)),
				})
				expect(countRuns(docsCounter)).toBe(1)
			},
		)
	},
)
