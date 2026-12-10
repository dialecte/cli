import { symlinkSync } from 'node:fs'
import { join } from 'node:path'

import { moduleOf } from '../../test/rules-import-run.ts'
import {
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { GATE_SCOPE_VARIABLES } from '../lib/gate/selection.constants.ts'
import { fillMessage } from '../lib/knowledge/standard/fill-message.ts'
import { STALE_COVERED_ENTRY_MESSAGE } from '../lib/rules/check-unregistered-refusal.constants.ts'
import { runRules } from './rules.ts'

import { describe, expect, it } from 'vitest'

import type { RuleFinding } from '../lib/rules/check-code-rules.types.ts'

const LIST_FILE = 'src/lib/engine-exits/covered-modules.json'
const MODULE_FILE = 'src/commands/widget.ts'
const PACKAGE_JSON = `${JSON.stringify({ name: '@dialecte/demo' })}\n`
const COVERED_LIST = `${JSON.stringify([MODULE_FILE])}\n`

/** A module whose refusal call holds `literal`, on the second line. */
function refusalModuleOf(params: { literal: string; trailer?: string }): string {
	return moduleOf([
		'export function decide(params: { id: number }): { refusal: string } | undefined {',
		`\tif (params.id < 0) return { refusal: ${params.literal} }${params.trailer ?? ''}`,
		'\treturn undefined',
		'}',
	])
}

const CLEAN_MODULE = refusalModuleOf({ literal: 'REFUSALS.negative' })
const SENTENCE_MODULE = refusalModuleOf({
	literal: "'the id is negative here'",
})
const ALLOWED_MODULE = refusalModuleOf({
	literal: "'the id is negative here'",
	trailer: ' // dialecte-allow unregistered-refusal: kept in place',
})
const SENTENCE_MODULE_TOUCHED = moduleOf([
	'export function decide(params: { id: number }): { refusal: string } | undefined {',
	"\tif (params.id < 0) return { refusal: 'the id is negative here' }",
	'\treturn undefined',
	'}',
	'// a line the change adds below the untouched sentence',
])
const HELPER_MODULE = moduleOf([
	'function refuseWith(params: { reason: string }): { refusal: string } {',
	'\treturn { refusal: params.reason }',
	'}',
	'',
	'export function decide(params: { id: number }): { refusal: string } | undefined {',
	"\tif (params.id < 0) return refuseWith({ reason: 'the id is negative here' })",
	'\treturn undefined',
	'}',
])
const FAULT_LIST_MODULE = moduleOf([
	'export function faultsOf(params: { id: number }): string[] {',
	'\tconst faults: string[] = []',
	"\tif (params.id < 0) faults.push('the id is negative here')",
	'\treturn faults',
	'}',
])

type RunParams = {
	/** The files of the base commit. */
	base: Record<string, string>
	/** The files written after the base commit, uncommitted. */
	change?: Record<string, string>
	/** Symbolic links made after the change: path in the scratch root → link target. */
	links?: Record<string, string>
	/** The file `rules` judges. */
	file?: string
}

/** The `rules` result on `file`, the base commit the base of the run. */
function runOf(params: RunParams): ReturnType<typeof runRules> {
	const root = createScratchRepository(params.base)
	writeFiles({ root, files: params.change ?? {} })
	for (const [path, target] of Object.entries(params.links ?? {})) {
		symlinkSync(target, join(root, path))
	}
	return runRules({
		cwd: root,
		argv: [params.file ?? MODULE_FILE, '--json'],
		environment: {
			XDG_CONFIG_HOME: temporaryFolder('dialecte-config-'),
			[GATE_SCOPE_VARIABLES.base]: git({
				root,
				args: ['rev-parse', 'HEAD'],
			}).trim(),
		},
	})
}

function findingsOf(params: RunParams): RuleFinding[] {
	return (JSON.parse(runOf(params).output) as { findings: RuleFinding[] }).findings
}

function unregisteredOf(params: {
	findings: readonly RuleFinding[]
}): { file: string; line: number; severity: string }[] {
	return params.findings
		.filter((finding) => finding.rule === 'unregistered-refusal')
		.map((finding) => ({
			file: finding.file,
			line: finding.line,
			severity: finding.severity,
		}))
}

const BASE_FILES = { 'package.json': PACKAGE_JSON, [LIST_FILE]: COVERED_LIST }

describe('dialecte rules: unregistered-refusal', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	it.each([
		{
			label: 'a sentence at a refusal call, added by the change',
			base: { ...BASE_FILES, [MODULE_FILE]: CLEAN_MODULE },
			change: { [MODULE_FILE]: SENTENCE_MODULE },
			line: 2,
		},
		{
			label: 'a sentence at a refusal call the base already holds',
			base: { ...BASE_FILES, [MODULE_FILE]: SENTENCE_MODULE },
			change: { [MODULE_FILE]: SENTENCE_MODULE_TOUCHED },
			line: 2,
		},
		{
			label: 'a sentence reaching the answer through a helper',
			base: { ...BASE_FILES, [MODULE_FILE]: CLEAN_MODULE },
			change: { [MODULE_FILE]: HELPER_MODULE },
			line: 6,
		},
		{
			label: 'a sentence pushed into a fault list',
			base: { ...BASE_FILES, [MODULE_FILE]: CLEAN_MODULE },
			change: { [MODULE_FILE]: FAULT_LIST_MODULE },
			line: 3,
		},
		{
			label: 'a dialecte-allow comment naming the rule on the flagged line',
			base: { ...BASE_FILES, [MODULE_FILE]: CLEAN_MODULE },
			change: { [MODULE_FILE]: ALLOWED_MODULE },
			line: 2,
		},
	])('$label → one error on the literal, never softened', ({ base, change, line }) => {
		expect(unregisteredOf({ findings: findingsOf({ base, change }) })).toEqual([
			{ file: MODULE_FILE, line, severity: 'error' },
		])
	})

	it('a sentence in a covered module → rules exits 1', () => {
		expect(
			runOf({
				base: { ...BASE_FILES, [MODULE_FILE]: CLEAN_MODULE },
				change: { [MODULE_FILE]: SENTENCE_MODULE },
			}).exitCode,
		).toBe(1)
	})

	it.each([
		{ label: 'not JSON', list: 'not json\n' },
		{
			label: 'a JSON object',
			list: `${JSON.stringify({ files: [MODULE_FILE] })}\n`,
		},
		{
			label: 'an array holding a number',
			list: `${JSON.stringify([MODULE_FILE, 3])}\n`,
		},
	])('a covered list that is $label → one error on the list file, line 1', ({ list }) => {
		expect(
			unregisteredOf({
				findings: findingsOf({
					base: { ...BASE_FILES, [MODULE_FILE]: CLEAN_MODULE },
					change: { [LIST_FILE]: list, [MODULE_FILE]: SENTENCE_MODULE },
				}),
			}).filter((finding) => finding.file === LIST_FILE),
		).toEqual([{ file: LIST_FILE, line: 1, severity: 'error' }])
	})
})

function unregisteredWithMessageOf(params: {
	findings: readonly RuleFinding[]
}): { file: string; line: number; severity: string; message: string }[] {
	return params.findings
		.filter((finding) => finding.rule === 'unregistered-refusal')
		.map((finding) => ({
			file: finding.file,
			line: finding.line,
			severity: finding.severity,
			message: finding.message,
		}))
}

function listOf(params: { entries: readonly string[] }): string {
	return `${JSON.stringify(params.entries)}\n`
}

function staleFindingOf(params: { entry: string }): {
	file: string
	line: number
	severity: string
	message: string
} {
	return {
		file: LIST_FILE,
		line: 1,
		severity: 'error',
		message: fillMessage({
			template: STALE_COVERED_ENTRY_MESSAGE,
			values: { entry: params.entry },
		}),
	}
}

const LIST_BASE = { 'package.json': PACKAGE_JSON, [MODULE_FILE]: CLEAN_MODULE }

describe(
	'dialecte rules: unregistered-refusal, covered list entries',
	{ timeout: SCRATCH_GIT_CASE_TIMEOUT },
	() => {
		it.each([
			{ label: 'R-1 a dot-slash entry', entry: `./${MODULE_FILE}` },
			{ label: 'R-3 a repeated-slash entry', entry: 'src//commands/widget.ts' },
		])('$label → the module is covered, no error on the list file', ({ entry }) => {
			const findings = unregisteredWithMessageOf({
				findings: findingsOf({
					base: { ...LIST_BASE, [LIST_FILE]: listOf({ entries: [entry] }) },
					change: { [MODULE_FILE]: SENTENCE_MODULE },
				}),
			})
			expect(findings.map((finding) => [finding.file, finding.line, finding.severity])).toEqual([
				[MODULE_FILE, 2, 'error'],
			])
		})

		it('R-2 a plain entry, clean module → no unregistered-refusal finding (guard)', () => {
			expect(
				unregisteredWithMessageOf({
					findings: findingsOf({
						base: { ...LIST_BASE, [LIST_FILE]: listOf({ entries: [MODULE_FILE] }) },
						change: { [MODULE_FILE]: `${CLEAN_MODULE}// touched\n` },
					}),
				}),
			).toEqual([])
		})

		it('R-8 an empty list → no unregistered-refusal finding (guard)', () => {
			expect(
				unregisteredWithMessageOf({
					findings: findingsOf({
						base: { ...LIST_BASE, [LIST_FILE]: listOf({ entries: [] }) },
						change: { [MODULE_FILE]: SENTENCE_MODULE },
					}),
				}),
			).toEqual([])
		})

		it.each([
			{ label: 'R-4 a trailing space', entry: `${MODULE_FILE} ` },
			{ label: 'R-5 a missing file', entry: 'src/commands/gone.ts' },
			{ label: 'R-6 a directory', entry: 'src/commands' },
			{ label: 'R-7 outside the package', entry: '../widget.ts' },
			{ label: 'R-12 a dot-dot segment', entry: 'src/../src/commands/widget.ts' },
			{ label: 'R-13 an empty string', entry: '' },
			{ label: 'R-14 an absolute path', entry: '/abs/widget.ts' },
		])('$label → one error on the list file, line 1, naming the entry', ({ entry }) => {
			const findings = unregisteredWithMessageOf({
				findings: findingsOf({
					base: { ...LIST_BASE, [LIST_FILE]: listOf({ entries: [entry] }) },
					change: { [MODULE_FILE]: SENTENCE_MODULE },
				}),
			}).filter((finding) => finding.file === LIST_FILE)
			expect(findings).toEqual([staleFindingOf({ entry })])
			expect(findings[0].message).toContain(`\`${entry}\``)
		})

		it('R-14 an absolute entry → rules exits 1', () => {
			expect(
				runOf({
					base: { ...LIST_BASE, [LIST_FILE]: listOf({ entries: ['/abs/widget.ts'] }) },
					change: { [MODULE_FILE]: SENTENCE_MODULE },
				}).exitCode,
			).toBe(1)
		})

		it('R-9 a stale entry beside a valid one → the valid one still covers, one error for the stale one', () => {
			const found = unregisteredWithMessageOf({
				findings: findingsOf({
					base: {
						...LIST_BASE,
						[LIST_FILE]: listOf({ entries: ['src/commands/gone.ts', MODULE_FILE] }),
					},
					change: { [MODULE_FILE]: SENTENCE_MODULE },
				}),
			})
			expect(found).toHaveLength(2)
			expect(found).toContainEqual(staleFindingOf({ entry: 'src/commands/gone.ts' }))
			expect(found.filter((finding) => finding.file === MODULE_FILE)).toHaveLength(1)
		})

		it('R-10 two stale entries → two errors in list order, each naming its own entry', () => {
			const entries = ['src/commands/first-gone.ts', 'src/commands/second-gone.ts']
			expect(
				unregisteredWithMessageOf({
					findings: findingsOf({
						base: { ...LIST_BASE, [LIST_FILE]: listOf({ entries }) },
						change: { [MODULE_FILE]: SENTENCE_MODULE },
					}),
				}),
			).toEqual(entries.map((entry) => staleFindingOf({ entry })))
		})

		it('R-15 a symlink loop → one stale-entry error, no crash', () => {
			const entry = 'src/commands/loop.ts'
			let run!: ReturnType<typeof runOf>
			expect(() => {
				run = runOf({
					base: { ...LIST_BASE, [LIST_FILE]: listOf({ entries: [entry, MODULE_FILE] }) },
					change: { [MODULE_FILE]: SENTENCE_MODULE },
					links: { [entry]: 'loop.ts' },
				})
			}).not.toThrow()
			const found = unregisteredWithMessageOf({
				findings: (JSON.parse(run.output) as { findings: RuleFinding[] }).findings,
			})
			expect(found.filter((finding) => finding.file === LIST_FILE)).toEqual([
				staleFindingOf({ entry }),
			])
			expect(found.filter((finding) => finding.file === MODULE_FILE)).toHaveLength(1)
			expect(found.find((finding) => finding.file === LIST_FILE)?.message).toContain(`\`${entry}\``)
			expect(run.exitCode).toBe(1)
		})
	},
)
