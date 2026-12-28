/**
 * The commands this package's fast gate declares for its scoped steps, run as the gate runs them (a shell, from the
 * package root, the scoped variables set): with only a file no test relates to listed as changed, the tests step
 * runs no test and selects nothing, and the rules step passes. A step that ran every test, or ignored the
 * changed list, fails here. The rules step writes a record into the git folder of the package it judges, so it runs
 * on a copy of the package, and is handed the copy's HEAD as the gate's base, because a gate always hands a commit
 * and rules refuses a base that names none.
 */
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { stripVTControlCharacters } from 'node:util'

import { createPackageCopy } from '../../../test/package-copy.ts'
import { scopeRunOf } from '../../../test/scope-run.ts'
import { git, temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import {
	BASE,
	CHANGED_VARIABLE,
	ONLY_CHANGED_FILE,
	PACKAGE_ROOT,
	TREE,
} from '../../../test/step4-cases.constants.ts'
import {
	HELPER_SCENARIO_TIMEOUT,
	OWN_SCOPED_STEP_KILL_BOUND_MS,
} from '../../../test/test-timing.constants.ts'
import { readPackageJson } from '../package-json.ts'
import { QUALITY_RECORD_FILE } from '../quality/quality.constants.ts'
import { resolveGateSteps } from './gate-config.ts'
import { judgeSelection } from './selection.ts'

import { describe, expect, it } from 'vitest'

/**
 * The command of the own package's fast step `name`, as resolved; a failing one when there is no such step or it is
 * not scoped (the default `tests` step runs the suite itself: never run it from here).
 */
function commandOf(name: string): string {
	const steps = resolveGateSteps({ packageJson: readPackageJson(PACKAGE_ROOT), mode: 'fast' })
	const step = steps.find((each) => each.name === name)
	return step?.scoped === true ? step.run : 'echo no scoped step; exit 99'
}

/** The full HEAD commit of the repository at `root`: a real commit, as a gate always hands one as its base. */
function headOf(root: string): string {
	return git({ root, args: ['rev-parse', 'HEAD'] }).trim()
}

/**
 * Runs `command` from `cwd` (default the package root) with the scoped variables of a gate whose only changed path is
 * `changed`, and whose base is `base` (default BASE).
 */
function runScoped(params: { command: string; cwd?: string; changed?: string; base?: string }) {
	const base = params.base ?? BASE
	const folder = temporaryFolder('dialecte-own-scoped-')
	writeFiles({ root: folder, files: { changed: `${params.changed ?? ONLY_CHANGED_FILE}\0` } })
	const selection = join(folder, 'selection.json')
	const run = spawnSync('sh', ['-c', params.command], {
		cwd: params.cwd ?? PACKAGE_ROOT,
		encoding: 'utf8',
		timeout: OWN_SCOPED_STEP_KILL_BOUND_MS,
		env: {
			...process.env,
			DIALECTE_GATE_BASE: base,
			DIALECTE_GATE_TREE: TREE,
			[CHANGED_VARIABLE]: join(folder, 'changed'),
			DIALECTE_GATE_SELECTION: selection,
		},
	})
	return {
		status: run.status,
		output: `${run.stdout}${run.stderr}`,
		selection,
		scopeRun: scopeRunOf({ base, tree: TREE, changedCount: 1, folder }),
	}
}

describe('the own package’s scoped fast steps, run as the gate runs them', () => {
	it(
		'only a file no test relates to is changed → the tests step exits 0 without a test line and selects nothing',
		{ timeout: HELPER_SCENARIO_TIMEOUT },
		() => {
			const ran = runScoped({ command: commandOf('tests') })

			expect({
				status: ran.status,
				ranTests: /^\s*Tests\s/m.test(stripVTControlCharacters(ran.output)),
			}).toEqual({
				status: 0,
				ranTests: false,
			})
			expect(judgeSelection({ path: ran.selection, scopeRun: ran.scopeRun })).toMatchObject({
				selection: { base: BASE, tree: TREE, changed: 1, ids: [] },
			})
		},
	)

	it(
		'only package.json changed → the tests step runs no test, selects nothing (the gate passes it) and leaves it to CI',
		{ timeout: HELPER_SCENARIO_TIMEOUT },
		() => {
			const ran = runScoped({ command: commandOf('tests'), changed: 'package.json' })

			expect(ran.status).toBe(0)
			expect(/^\s*Tests\s/m.test(stripVTControlCharacters(ran.output))).toBe(false)
			expect(judgeSelection({ path: ran.selection, scopeRun: ran.scopeRun })).toMatchObject({
				selection: { ids: [], skipped: [expect.objectContaining({ id: 'left-to-ci' })] },
			})
		},
	)

	it(
		'the same changed list → the rules step reads it and exits 0',
		{ timeout: HELPER_SCENARIO_TIMEOUT },
		() => {
			const copy = createPackageCopy({ root: temporaryFolder('dialecte-package-copy-') })

			const ran = runScoped({ command: commandOf('rules'), cwd: copy, base: headOf(copy) })

			expect({
				status: ran.status,
				output: ran.output,
				recorded: existsSync(join(copy, '.git', QUALITY_RECORD_FILE)),
			}).toMatchObject({ status: 0, recorded: true })
		},
	)
})
