/**
 * The gate source over a package.json that cannot be read: a lot's hook tier refuses the base branch tip's, naming the
 * tip, before anything is built from it; a tree's or the working files' is refused too, never read as another one.
 */
import { commitIn } from '../../../test/landing-repository.ts'
import { scopeGuardLotOf } from '../../../test/scope-guard-lot.ts'
import { createScratchRepository, git, writeFiles } from '../../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { GateConfigError, resolveHookSteps } from '../gate/gate-config.ts'
import { readGateSource } from './local-check-steps.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

const LOT_HOOK = [{ name: 'lot-hook', run: 'true' }]
const TIP = 'the hook tier at the base branch tip (refs/heads/main): '
const ROUTE = '; fix it, then run the command again'
const VALID = '{ "name": "demo" }\n'

/** The worktree of a lot whose own gate has the hook list `LOT_HOOK`, main's package.json then written as `tip`. */
function lotUnderTip(tip: string): string {
	const lot = scopeGuardLotOf({ dialecte: { gate: { full: LOT_HOOK, hook: LOT_HOOK } } })
	commitIn({
		root: lot.root,
		files: { 'package.json': tip },
		message: 'chore: main moves its gate',
	})
	return lot.worktree
}

describe(
	'readGateSource in a lot: the base branch tip that cannot be read',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each([
			['null', 'null'],
			['a list', '[]'],
			['a number', '3'],
			['a text', '"x"'],
		])('a tip gate that is %s -> refused naming the tip', (_name, gate) => {
			const root = lotUnderTip(`{ "dialecte": { "gate": ${gate} } }\n`)

			expect(() => readGateSource({ root })).toThrow(
				new GateConfigError(`${TIP}dialecte.gate is an object of step lists`),
			)
		})

		it.each([
			['no JSON', '{ not json\n', 'it is not JSON'],
			['a list', '[]\n', 'it is no JSON object'],
			['a dialecte that is a number', '{ "dialecte": 3 }\n', '"dialecte" must be an object'],
		])('a tip package.json holding %s -> refused naming the tip', (_name, tip, words) => {
			const root = lotUnderTip(tip)

			expect(() => readGateSource({ root })).toThrow(
				new GateConfigError(`${TIP}refs/heads/main:package.json cannot be read: ${words}`),
			)
		})

		it.each([
			['null', 'null'],
			['a list', '["check"]'],
			['a text', '"check"'],
		])('a tip gate whose skip is %s -> refused naming the tip', (_name, skip) => {
			const root = lotUnderTip(`{ "dialecte": { "gate": { "skip": ${skip} } } }\n`)

			expect(() => readGateSource({ root })).toThrow(
				new GateConfigError(
					`${TIP}dialecte.gate.skip: a map of default step names to reasons, such as { "skills": "no skills folder" }`,
				),
			)
		})

		// guards: green at the base too
		it.each([
			['a step this cli does not know', '{}', 'future-step'],
			['a step the tip can run', '{ "check": "true" }', 'check'],
		])(
			'a tip gate whose skip names %s, the lot able to run its steps -> the steps of the tip, as before',
			(_name, scripts, skipped) => {
				const root = lotUnderTip(
					`{ "scripts": ${scripts}, "dialecte": { "gate": { "full": [{ "name": "tip-step", "run": "true" }], "hook": [{ "name": "tip-step", "run": "true" }], "skip": { "${skipped}": "not here" } } } }\n`,
				)

				const source = readGateSource({ root })

				expect(resolveHookSteps({ source }).map((step) => step.name)).toEqual(['tip-step'])
			},
		)

		// guards: green at the base too
		it.each([
			['no JSON', '{ not json\n'],
			['a list', '[]\n'],
		])(
			'a tip package.json holding %s, a caller that runs no hook tier -> the hook list of the lot, as before',
			(_name, tip) => {
				const source = readGateSource({ root: lotUnderTip(tip), ignoreRefusedTier: true })

				expect(resolveHookSteps({ source }).map((step) => step.name)).toEqual(['lot-hook'])
			},
		)
	},
)

describe(
	'readGateSource outside a lot: a package.json that cannot be read',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each([
			['no JSON', '{ not json\n', 'it is not JSON'],
			['a list', '[]\n', 'it is no JSON object'],
		])(
			'a tree whose package.json holds %s, a valid one in the working files and handed -> refused naming the tree',
			(_name, text, words) => {
				const root = createScratchRepository({ 'package.json': text })
				const tree = git({ root, args: ['rev-parse', 'HEAD^{tree}'] }).trim()
				writeFiles({ root, files: { 'package.json': VALID } })

				expect(() => readGateSource({ root, tree, packageJson: { name: 'demo' } })).toThrow(
					new GateConfigError(`${tree}:package.json cannot be read: ${words}${ROUTE}`),
				)
			},
		)

		it('working files whose package.json is no JSON, none handed -> refused naming the file', () => {
			const root = createScratchRepository({ 'package.json': VALID })
			writeFiles({ root, files: { 'package.json': '{ not json\n' } })

			expect(() => readGateSource({ root })).toThrow(
				new GateConfigError(`${root}/package.json cannot be read: it is not JSON${ROUTE}`),
			)
		})

		it('working files with an invalid dialecte.json and no package.json, none handed -> refused, never the default lists', () => {
			const root = createScratchRepository({ 'dialecte.json': '{ "schema": 2 }\n' })

			expect(() => readGateSource({ root })).toThrow(
				new GateConfigError('dialecte.json: "schema" is 1'),
			)
		})
	},
)
