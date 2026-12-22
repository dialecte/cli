/** A vitest package for the cases of `gate --hook`'s tdd step: a counting hook step and the red then green of one case. */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { runTdd } from '../src/commands/tdd.ts'
import { ADD_TEST, IMPLEMENTED, STUB } from './hook-tdd-package.constants.ts'
import { countingStep, createCounter } from './scratch-checks.ts'
import { git, writeFiles } from './scratch-repository.ts'
import { createVitestPackage } from './scratch-vitest-package.ts'

import type { GateStep } from '../src/lib/gate/gate-config.types.ts'

/** A vitest package whose full gate and, when `declared`, hook list run one counting `check` step. */
export function hookPackage(params: { declared: boolean }): { root: string; counter: string } {
	const counter = createCounter()
	const check: GateStep = countingStep({ counter, name: 'check' })
	const root = createVitestPackage({
		dialecte: { gate: { full: [check], ...(params.declared && { hook: [check] }) } },
	})
	return { root, counter }
}

export function tdd(params: { root: string; argv: string[] }) {
	return runTdd({
		cwd: params.root,
		argv: params.argv,
		now: () => new Date('2026-11-17T12:00:00.000Z'),
	})
}

/** The test station's red, then the implement station's green, every file staged for the commit. */
export async function redThenGreen(root: string): Promise<void> {
	writeFiles({ root, files: { 'src/add.ts': STUB, 'src/add.test.ts': ADD_TEST } })
	await tdd({ root, argv: ['red'] })
	writeFileSync(join(root, 'src/add.ts'), IMPLEMENTED)
	await tdd({ root, argv: ['green'] })
	git({ root, args: ['add', '-A'] })
}
