/**
 * `runGateSteps` and the CI check step `npx --no-install dialecte ci check` (a `fromCi` step): it runs the
 * installed `node_modules/.bin/dialecte` directly, never npx and never the gate's own cli; a missing installed
 * bin fails the step without a throw. A listed step of the same text still runs as written. A fake npx first on
 * the PATH records any npx call.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { installFakeDialecte, putFakeNpxFirstOnPath } from '../../../test/installed-cli-fixture.ts'
import { createCounter, countRuns } from '../../../test/scratch-checks.ts'
import { temporaryFolder } from '../../../test/scratch-repository.ts'
import { STORE_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { shellQuote } from '../shell-quote.ts'
import { runGateSteps } from './run-gate.ts'
import { renderStepLine } from './step-line.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

import type { PackageJson } from '../package-json.types.ts'
import type { GateStep } from './gate-config.types.ts'

const NO_SCRIPTS: PackageJson = { scripts: {} }

/** A command resolver that must never be called: the gate's own cli is not used for an installed step. */
function resolveNothing(): string[] {
	throw new Error('the gate own cli must not be used')
}

/** The lines a script appended to its record file. */
function recordOf(file: string): string[] {
	return existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean) : []
}

/** A step that appends a line to `counter` when it runs. */
function countingStep(params: { name: string; counter: string }): GateStep {
	return { name: params.name, run: `echo run >> ${shellQuote(params.counter)}` }
}

const CI_CHECK_STEP: GateStep = {
	name: 'ci check',
	run: 'npx --no-install dialecte ci check',
	fromCi: true,
}

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

describe('runGateSteps with the installed dialecte', { timeout: STORE_CASE_TIMEOUT }, () => {
	it('a fromCi step npx --no-install dialecte ci check, installed cli with a manifest → it passes, only the installed bin ran with "ci check", npx never ran, the line carries (dialecte 9.9.9, installed) before (from CI check)', async () => {
		const root = temporaryFolder('dialecte-installed-step-')
		const installed = installFakeDialecte({ root, manifest: true })
		const npx = putFakeNpxFirstOnPath()

		const results = await runGateSteps({
			root,
			steps: [CI_CHECK_STEP],
			packageJson: NO_SCRIPTS,
			resolveOwnCommand: resolveNothing,
		})

		expect({
			status: results[0].status,
			installedRecord: recordOf(installed),
			npxRecord: recordOf(npx),
			line: renderStepLine(results[0]),
		}).toEqual({
			status: 'passed',
			installedRecord: ['ci check'],
			npxRecord: [],
			line: expect.stringMatching(/\(dialecte 9\.9\.9, installed\)\s+\(from CI check\)$/),
		})
	})

	it('a fromCi step npx --no-install dialecte ci check, installed bin with no cli package.json → it passes, only the installed bin ran, the line carries (dialecte unknown, installed) before (from CI check)', async () => {
		const root = temporaryFolder('dialecte-installed-step-')
		const installed = installFakeDialecte({ root, manifest: false })
		const npx = putFakeNpxFirstOnPath()

		const results = await runGateSteps({
			root,
			steps: [CI_CHECK_STEP],
			packageJson: NO_SCRIPTS,
			resolveOwnCommand: resolveNothing,
		})

		expect({
			status: results[0].status,
			installedRecord: recordOf(installed),
			npxRecord: recordOf(npx),
			line: renderStepLine(results[0]),
		}).toEqual({
			status: 'passed',
			installedRecord: ['ci check'],
			npxRecord: [],
			line: expect.stringMatching(/\(dialecte unknown, installed\)\s+\(from CI check\)$/),
		})
	})

	it('a fromCi step npx --no-install dialecte ci check and no node_modules/.bin/dialecte → no throw, the step fails naming npm ci, the step before passed, the one after is not run, npx never ran', async () => {
		const root = temporaryFolder('dialecte-installed-step-')
		const counter = createCounter()
		const npx = putFakeNpxFirstOnPath()

		const results = await runGateSteps({
			root,
			steps: [
				countingStep({ name: 'first', counter }),
				CI_CHECK_STEP,
				countingStep({ name: 'last', counter }),
			],
			packageJson: NO_SCRIPTS,
			resolveOwnCommand: resolveNothing,
		})

		expect({
			statuses: results.map(function nameAndStatus(result) {
				return [result.step.name, result.status]
			}),
			ciCheckLine: renderStepLine(results[1]),
			runs: countRuns(counter),
			npxRecord: recordOf(npx),
		}).toEqual({
			statuses: [
				['first', 'passed'],
				['ci check', 'failed'],
				['last', 'not-run'],
			],
			ciCheckLine: expect.stringContaining(
				'no installed dialecte at node_modules/.bin/dialecte: run npm ci',
			),
			runs: 1,
			npxRecord: [],
		})
	})

	it('a listed step (not fromCi) npx --no-install dialecte ci check → it runs as written through npx, the installed bin never ran, the step failed (the fake npx exits 1)', async () => {
		const root = temporaryFolder('dialecte-installed-step-')
		const installed = installFakeDialecte({ root, manifest: true })
		const npx = putFakeNpxFirstOnPath()

		const results = await runGateSteps({
			root,
			steps: [{ name: 'ci', run: 'npx --no-install dialecte ci check' }],
			packageJson: NO_SCRIPTS,
			resolveOwnCommand: resolveNothing,
		})

		expect({
			status: results[0].status,
			npxRecord: recordOf(npx),
			installedRecord: recordOf(installed),
		}).toEqual({
			status: 'failed',
			npxRecord: ['npx --no-install dialecte ci check'],
			installedRecord: [],
		})
	})

	it('a fromCi step npx --no-install dialecte ci check, installed cli whose package.json is not JSON → no throw, it passes, only the installed bin ran, the line carries (dialecte unknown, installed) before (from CI check)', async () => {
		const root = temporaryFolder('dialecte-installed-step-')
		const installed = installFakeDialecte({ root, manifest: true })
		writeFileSync(join(root, 'node_modules', '@dialecte', 'cli', 'package.json'), '{ "version": \n')
		putFakeNpxFirstOnPath()

		await expect(
			runGateSteps({
				root,
				steps: [CI_CHECK_STEP],
				packageJson: NO_SCRIPTS,
				resolveOwnCommand: resolveNothing,
			}).then(function lineOf(results) {
				return { status: results[0].status, line: renderStepLine(results[0]) }
			}),
		).resolves.toEqual({
			status: 'passed',
			line: expect.stringMatching(/\(dialecte unknown, installed\)\s+\(from CI check\)$/),
		})
		expect(recordOf(installed)).toEqual(['ci check'])
	})

	it('a fromCi step npx --no-install dialecte ci check, installed cli whose package.json is null → no throw, it passes, the line carries (dialecte unknown, installed) before (from CI check)', async () => {
		const root = temporaryFolder('dialecte-installed-step-')
		installFakeDialecte({ root, manifest: true })
		writeFileSync(join(root, 'node_modules', '@dialecte', 'cli', 'package.json'), 'null\n')
		putFakeNpxFirstOnPath()

		await expect(
			runGateSteps({
				root,
				steps: [CI_CHECK_STEP],
				packageJson: NO_SCRIPTS,
				resolveOwnCommand: resolveNothing,
			}).then(function lineOf(results) {
				return { status: results[0].status, line: renderStepLine(results[0]) }
			}),
		).resolves.toEqual({
			status: 'passed',
			line: expect.stringMatching(/\(dialecte unknown, installed\)\s+\(from CI check\)$/),
		})
	})
})
