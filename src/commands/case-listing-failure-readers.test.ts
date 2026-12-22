/**
 * The readers that already refuse a test file whose cases are not listed keep doing so (BRK-1, rows K-1..K-4):
 * `tdd status`, the gate's tdd step and the hook, `tdd green`, over a package whose file B does not parse (never
 * frozen: red refuses it) or whose frozen file a production edit broke.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { tddIn as tdd } from '../../test/carry-tdd-workspace.ts'
import {
	ADD_BROKEN,
	ADD_FILE,
	ADD_IMPLEMENTED,
	ADD_STUB,
	ADD_TEST_FILE,
	ADD_TEST_TEXT,
	B_FILE,
	CANNOT_LIST_LABEL,
	GREEN_REFUSED_LABEL,
	HOOK_TDD_FAIL_PREFIX,
	NOT_LISTED_REASON_SEGMENT,
	UNFROZEN_REASON_PREFIX,
} from '../../test/case-listing-failure.constants.ts'
import { runHookIn } from '../../test/gate-hook.ts'
import { countingStep, createCounter } from '../../test/scratch-checks.ts'
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import { CANNOT_LIST, SYNTAX_ERROR_TEXT } from '../../test/tdd-bugs-zero-cases.constants.ts'
import { HELPER_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readPackageJson } from '../lib/package-json.ts'
import { checkTddReceipts } from '../lib/tdd/check-tdd-receipts.ts'

import { describe, expect, it } from 'vitest'

import type { GateStep } from '../lib/gate/gate-config.types.ts'

/** A vitest package whose hook declares one counting step, with `add` proven: red on its stub, then green. */
async function provenAddPackage(): Promise<string> {
	const check: GateStep = countingStep({ counter: createCounter(), name: 'check' })
	const root = createVitestPackage({ dialecte: { gate: { full: [check], hook: [check] } } })
	writeFiles({ root, files: { [ADD_FILE]: ADD_STUB, [ADD_TEST_FILE]: ADD_TEST_TEXT } })
	await tdd({ cwd: root, argv: ['red'] })
	writeFileSync(join(root, ADD_FILE), ADD_IMPLEMENTED)
	await tdd({ cwd: root, argv: ['green'] })
	return root
}

/** The package with B beside the proven add: B does not parse, red never froze it. */
async function brokenBesideProvenPackage(): Promise<string> {
	const root = await provenAddPackage()
	writeFiles({ root, files: { [B_FILE]: SYNTAX_ERROR_TEXT } })
	return root
}

/** Whether a line of `lines` starts with `prefix`. */
function hasLineStarting(params: { lines: readonly string[]; prefix: string }): boolean {
	return params.lines.some((line) => line.startsWith(params.prefix))
}

describe(
	'a test file whose cases cannot be listed is refused by the readers that read it',
	{ timeout: HELPER_SCENARIO_TIMEOUT },
	() => {
		it('K-1: B does not parse beside a proven file → tdd status prints cannot list B, exit 0', async () => {
			const root = await brokenBesideProvenPackage()

			const status = await tdd({ cwd: root, argv: ['status'] })

			expect({
				exitCode: status.exitCode,
				listed: hasLineStarting({
					lines: status.output.split('\n'),
					prefix: `${CANNOT_LIST_LABEL}  ${B_FILE}  `,
				}),
			}).toEqual({ exitCode: 0, listed: true })
		})

		it('K-2: K-1, B never frozen → the gate step fails, test code changed outside tdd red: B, with the cannot list line; the hook fails at tdd naming B', async () => {
			const root = await brokenBesideProvenPackage()
			git({ root, args: ['add', '-A'] })

			const check = await checkTddReceipts({ root, packageJson: readPackageJson(root) })
			const hook = await runHookIn({ cwd: root })

			expect({
				status: check.status,
				reason: check.reason,
				listed: hasLineStarting({
					lines: check.lines ?? [],
					prefix: `${CANNOT_LIST_LABEL}  ${B_FILE}  `,
				}),
				hookExitCode: hook.exitCode,
				hookFirst: hook.output.split('\n')[0],
			}).toEqual({
				status: 'failed',
				reason: `${UNFROZEN_REASON_PREFIX}${B_FILE}`,
				listed: true,
				hookExitCode: 1,
				hookFirst: `${HOOK_TDD_FAIL_PREFIX}${UNFROZEN_REASON_PREFIX}${B_FILE}`,
			})
		})

		it('K-3: K-1 → tdd green refuses B: cannot list its cases, exit 1', async () => {
			const root = await brokenBesideProvenPackage()

			const green = await tdd({ cwd: root, argv: ['green'] })

			expect({
				exitCode: green.exitCode,
				refused: hasLineStarting({
					lines: green.output.split('\n'),
					prefix: `${GREEN_REFUSED_LABEL}  ${B_FILE}  ${CANNOT_LIST}`,
				}),
			}).toEqual({ exitCode: 1, refused: true })
		})

		it('K-4: a frozen file whose import a production edit breaks → the gate step fails, its reason counting the file whose cases cannot be listed, the cannot list line', async () => {
			const root = await provenAddPackage()
			writeFileSync(join(root, ADD_FILE), ADD_BROKEN)

			const check = await checkTddReceipts({ root, packageJson: readPackageJson(root) })

			expect({
				status: check.status,
				reasonNamesIt: (check.reason ?? '').includes(NOT_LISTED_REASON_SEGMENT),
				listed: hasLineStarting({
					lines: check.lines ?? [],
					prefix: `${CANNOT_LIST_LABEL}  ${ADD_TEST_FILE}  `,
				}),
			}).toEqual({ status: 'failed', reasonNamesIt: true, listed: true })
		})
	},
)
