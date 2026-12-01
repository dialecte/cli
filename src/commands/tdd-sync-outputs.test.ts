/**
 * The outputs of a skills sync are not production for any reader of the change, not only for the production hash: an
 * untracked file of a skill its host folder's manifest lists is not production for the judge of a case's failure (a
 * throw from it inside an asserting expect is no bug the test pins) nor for the count an exempt lot shows. A file of
 * the same folder the manifest does not list stays production.
 */
import { git, writeFiles } from '../../test/scratch-repository.ts'
import { createVitestPackage } from '../../test/scratch-vitest-package.ts'
import {
	SYNC_SKILLS_FOLDER,
	SYNCED_SKILL,
	SYNCED_SKILL_FILE,
	UNLISTED_SKILL_FILE,
} from '../../test/sync-outputs-workspace.constants.ts'
import { writeManifest } from '../../test/sync-outputs-workspace.ts'
import { LOT_TDD_SCENARIO_TIMEOUT } from '../../test/test-timing.constants.ts'
import { readLedger } from '../lib/tdd/tdd-files.ts'
import { runGate } from './gate.ts'
import { runTdd } from './tdd.ts'

import { describe, expect, it } from 'vitest'

import type { TddReceipt } from '../lib/tdd/tdd.types.ts'

const NOW = new Date('2026-11-30T12:00:00.000Z')

/** A helper of the synced skill: an untracked sync output once written. */
const SYNCED_HELPER = `${SYNC_SKILLS_FOLDER}/${SYNCED_SKILL}/helper.ts`
/** The same helper in a skill of the folder no manifest lists: production. */
const UNLISTED_HELPER = `${SYNC_SKILLS_FOLDER}/mine/helper.ts`
/** A helper that throws when called. */
const THROWING_HELPER =
	"export function helper(): number {\n\tthrow new Error('the helper broke')\n}\n"
/** The helper as the base commits it: it answers. */
const ANSWERING_HELPER = 'export function helper(): number {\n\treturn 1\n}\n'
const USES_TEST_FILE = 'src/uses.test.ts'
const USES_CASE = `${USES_TEST_FILE}::reads the helper`

/** A vitest package whose base commits a manifest of the first host skills folder listing the synced skill. */
function syncedPackage(): string {
	const root = createVitestPackage({
		dialecte: { gate: { fast: [{ name: 'check', run: 'true' }] } },
	})
	writeManifest({ root, folder: SYNC_SKILLS_FOLDER, installed: [SYNCED_SKILL] })
	git({ root, args: ['add', '-A'] })
	git({ root, args: ['commit', '-q', '--no-verify', '-m', 'chore: a skills sync manifest'] })
	return root
}

/** The synced package with `committed` committed in its base as well: tracked from then on. */
function syncedPackageHolding(committed: Record<string, string>): string {
	const root = syncedPackage()
	writeFiles({ root, files: committed })
	git({ root, args: ['add', '-A'] })
	git({
		root,
		args: ['commit', '-q', '--no-verify', '-m', 'chore: tracked files of the skills folder'],
	})
	return root
}

/** A test file whose one case calls `helper` of `helperFile` inside an asserting expect. */
function usesTestOf(helperFile: string): string {
	return [
		`import { helper } from '../${helperFile}'`,
		"import { expect, it } from 'vitest'",
		"it('reads the helper', () => { expect(helper()).toBe(1) })",
		'',
	].join('\n')
}

/** The kinds of the receipts of the case in the package's ledger, in order. */
function kindsOf(root: string): string[] {
	const ledger = readLedger(root)
	if ('failure' in ledger) return []
	return ledger.entries
		.filter(
			(entry): entry is TddReceipt =>
				entry.kind !== 'freeze' && `${entry.file}::${entry.name}` === USES_CASE,
		)
		.map((receipt) => receipt.kind)
}

/** `tdd red` on the package with the throwing helper written untracked at `helperFile` and the case calling it. */
function redOfThrowingHelper(helperFile: string) {
	return redOfThrowingHelperIn({ root: syncedPackage(), helperFile })
}

/** `tdd red` in `root` with the throwing helper written at `helperFile` and the case calling it. */
async function redOfThrowingHelperIn(params: { root: string; helperFile: string }) {
	const { root, helperFile } = params
	writeFiles({
		root,
		files: { [helperFile]: THROWING_HELPER, [USES_TEST_FILE]: usesTestOf(helperFile) },
	})
	const red = await runTdd({ cwd: root, argv: ['red'], now: () => NOW })
	return {
		kinds: kindsOf(root),
		line: red.output.split('\n').find((line) => line.includes(USES_CASE)),
	}
}

describe(
	'tdd red: a throw from a sync output is not production code',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('a new case whose expect calls a throwing helper of an untracked file the manifest lists → refused as an error, no red receipt', async () => {
			const red = await redOfThrowingHelper(SYNCED_HELPER)

			expect(red).toEqual({
				kinds: ['refused'],
				line: expect.stringMatching(new RegExp(`^refused +${USES_CASE} +error \\(not a red\\): `)),
			})
		})

		it('the same helper in a skill of the folder the manifest does not list (control) → red: an error production throws inside the expect', async () => {
			const red = await redOfThrowingHelper(UNLISTED_HELPER)

			expect(red).toEqual({
				kinds: ['red'],
				line: expect.stringMatching(new RegExp(`^red +${USES_CASE} +error-in-production: `)),
			})
		})

		it('the helper of a skill the manifest lists, committed answering then changed to throw (tracked control) → red: an error production throws inside the expect', async () => {
			const red = await redOfThrowingHelperIn({
				root: syncedPackageHolding({ [SYNCED_HELPER]: ANSWERING_HELPER }),
				helperFile: SYNCED_HELPER,
			})

			expect(red).toEqual({
				kinds: ['red'],
				line: expect.stringMatching(new RegExp(`^red +${USES_CASE} +error-in-production: `)),
			})
		})
	},
)

/** The gate's tdd line on the synced package, its lot exempt, with `written` the only change (untracked). */
function exemptLineOf(written: Record<string, string>): Promise<string | undefined> {
	return exemptLineIn({ root: syncedPackage(), written })
}

/** The gate's tdd line in `root`, its lot exempt, with `written` the only change. */
async function exemptLineIn(params: {
	root: string
	written: Record<string, string>
}): Promise<string | undefined> {
	const { root, written } = params
	writeFiles({
		root,
		files: { ...written, '.dialecte/lot.json': JSON.stringify({ tdd: 'exempt: a sync' }) },
	})
	const result = await runGate({ cwd: root, argv: ['--declare', `${SYNC_SKILLS_FOLDER}/`] })
	return result.output.split('\n').find((line) => line.startsWith('ok    tdd'))
}

describe(
	'the gate: an exempt lot counts no sync output among its production files',
	{ timeout: LOT_TDD_SCENARIO_TIMEOUT },
	() => {
		it('only an untracked file of a skill the manifest lists → 0 production file(s)', async () => {
			const line = await exemptLineOf({ [SYNCED_SKILL_FILE]: '# synced\n' })

			expect(line).toBe('ok    tdd  exempt: a sync (0 production file(s), 0 test file(s) changed)')
		})

		it('only an untracked file of a skill the manifest does not list (control) → 1 production file(s)', async () => {
			const line = await exemptLineOf({ [UNLISTED_SKILL_FILE]: '# mine\n' })

			expect(line).toBe('ok    tdd  exempt: a sync (1 production file(s), 0 test file(s) changed)')
		})

		it('only a file of a skill the manifest lists, committed then edited (tracked control) → 1 production file(s)', async () => {
			const line = await exemptLineIn({
				root: syncedPackageHolding({ [SYNCED_SKILL_FILE]: '# synced\n' }),
				written: { [SYNCED_SKILL_FILE]: '# synced\nedited\n' },
			})

			expect(line).toBe('ok    tdd  exempt: a sync (1 production file(s), 0 test file(s) changed)')
		})
	},
)
