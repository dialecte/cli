/**
 * `rules --json` against its versioned schema (`rules.schema.json`): real outputs validate, and a field the output
 * adds that the schema lacks is a fault, so a drift of either side fails here.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
	SIZE_FILE,
	SIZE_RESIGNED_SOURCE,
	SIZE_SOURCE,
	TOTAL_FILE,
	TOTAL_SOURCE,
} from '../../test/quality-workspace.constants.ts'
import { createQualityLot } from '../../test/quality-workspace.ts'
import { TEST_FILE } from '../../test/rules-lot-worktree.constants.ts'
import { createLotWorktree } from '../../test/rules-lot-worktree.ts'
import {
	createScratchRepository,
	git,
	temporaryFolder,
	writeFiles,
} from '../../test/scratch-repository.ts'
import { SCRATCH_GIT_CASE_TIMEOUT } from '../../test/test-timing.constants.ts'
import { faultLinesOf, schemaFaultsOf } from '../factory/json-schema/schema-faults.ts'
import { GATE_SCOPE_VARIABLES } from '../lib/gate/selection.constants.ts'
import { runRules } from './rules.ts'

import { describe, expect, it } from 'vitest'

import type { JsonSchema } from '../factory/json-schema/json-schema.types.ts'

const SCHEMA = JSON.parse(
	readFileSync(new URL('./rules.schema.json', import.meta.url), 'utf8'),
) as JsonSchema

const SOURCE = 'src/lib/add-item.ts'
const BROKEN_INDEX = 'skills/broken/references/api.json'

const MUTATING_WITH_OPT_OUT = [
	'// dialecte-allow argument-mutation: the caller hands a scratch list',
	'export function addItem(params: Params) {',
	'\tparams.items.push(1)',
	'}',
	'export function clearItems(params: Params) {',
	'\tparams.items.length = 0',
	'}',
	'',
].join('\n')

const ACT_FILE = 'src/widget/add-widget.test.ts'
const ACT_REPEATING_CALL = [
	"import { addWidget } from './add-widget.ts'",
	"import { runWidgetTestCases } from '@dialecte/demo/test'",
	"const testCases = { 'a widget': { sourceXml: '<Root/>' } }",
	'runWidgetTestCases.withExport({',
	'\ttestCases,',
	'\tact: async () => {',
	'\t\tawait addWidget({ id: 1 })',
	'\t\tawait addWidget({ id: 2 })',
	'\t},',
	'})',
	'',
].join('\n')

const CONTRIBUTOR_PACKAGE = `${JSON.stringify({ name: 'demo', dialecte: { profile: 'contributor' } })}\n`
const APP_PACKAGE = `${JSON.stringify({ name: 'demo-app' })}\n`

function machineOf(): Record<string, string> {
	return { XDG_CONFIG_HOME: temporaryFolder('dialecte-config-') }
}

function outputOf(params: { root: string; argv: string[] }): unknown {
	return JSON.parse(
		runRules({
			cwd: params.root,
			argv: [...params.argv, '--json'],
			environment: machineOf(),
		}).output,
	)
}

describe('dialecte rules --json: the schema', { timeout: SCRATCH_GIT_CASE_TIMEOUT }, () => {
	const scratchCases: Record<
		string,
		{ files: Record<string, string>; argv: string[]; expectedKeys: string[] }
	> = {
		'findings, an opt-out count and a missing word list validate': {
			files: {
				'package.json': CONTRIBUTOR_PACKAGE,
				[SOURCE]: MUTATING_WITH_OPT_OUT,
			},
			argv: [SOURCE],
			expectedKeys: [
				'allowed',
				'dialecteChanges',
				'errors',
				'files',
				'findings',
				'noForbiddenWordsList',
				'quality',
				'qualityLine',
				'warnings',
			],
		},
		'an API index that cannot be read validates with its not-run line': {
			files: {
				'package.json': CONTRIBUTOR_PACKAGE,
				[BROKEN_INDEX]: '{not json',
				[SOURCE]: 'export {}\n',
			},
			argv: [SOURCE],
			expectedKeys: [
				'dialecteChanges',
				'errors',
				'files',
				'findings',
				'noForbiddenWordsList',
				'quality',
				'qualityLine',
				'queryInLoopNotRun',
				'warnings',
			],
		},
		'an app with a file that is no Dialecte change validates with its verdicts and the count': {
			files: {
				'package.json': APP_PACKAGE,
				'src/view/panel.ts': 'export const panel = 1\n',
			},
			argv: ['src/view/panel.ts'],
			expectedKeys: [
				'dialecteChanges',
				'errors',
				'files',
				'findings',
				'notJudged',
				'quality',
				'qualityLine',
				'warnings',
			],
		},
	}

	for (const [title, testCase] of Object.entries(scratchCases))
		it(title, () => {
			const root = createScratchRepository(testCase.files)

			const output = outputOf({ root, argv: testCase.argv })

			expect({
				faults: faultLinesOf({
					faults: schemaFaultsOf({
						value: output,
						schema: SCHEMA,
						schemas: { 'rules.schema.json': SCHEMA },
					}),
				}),
				keys: Object.keys(output as object).sort(),
			}).toEqual({ faults: [], keys: testCase.expectedKeys })
		})

	it('an act-wide finding validates, its function line left out of the output', () => {
		const root = createScratchRepository({
			'package.json': `${JSON.stringify({ name: '@dialecte/demo' })}\n`,
			'src/v1/generated/definition.generated.ts': 'export {}\n',
			'src/widget/add-widget.ts':
				'export function addWidget(params: { id: number }) {\n\treturn params.id\n}\n',
			[ACT_FILE]: ACT_REPEATING_CALL,
		})

		const output = outputOf({ root, argv: [ACT_FILE] }) as {
			findings: { rule: string; functionLine?: number }[]
		}

		expect({
			faults: faultLinesOf({
				faults: schemaFaultsOf({
					value: output,
					schema: SCHEMA,
					schemas: { 'rules.schema.json': SCHEMA },
				}),
			}),
			findings: output.findings
				.filter((finding) => finding.rule === 'act-repeats-call')
				.map((finding) => 'functionLine' in finding),
		}).toEqual({ faults: [], findings: [false] })
	})

	it('a run on a lot worktree validates with its base line', () => {
		const worktree = createLotWorktree({ source: 'lot-link' })

		const output = outputOf({ root: worktree.root, argv: [TEST_FILE] })

		expect({
			faults: faultLinesOf({
				faults: schemaFaultsOf({
					value: output,
					schema: SCHEMA,
					schemas: { 'rules.schema.json': SCHEMA },
				}),
			}),
			hasBaseLine: typeof (output as { baseLine?: unknown }).baseLine === 'string',
		}).toEqual({ faults: [], hasBaseLine: true })
	})

	it('a scoped gate step outside a lot judged since an older gate base validates with its source, gate', () => {
		const { root } = createQualityLot({
			earlier: { 'notes.md': 'notes\n' },
			base: { [SIZE_FILE]: SIZE_SOURCE, [TOTAL_FILE]: TOTAL_SOURCE },
			uncommitted: { [SIZE_FILE]: SIZE_RESIGNED_SOURCE },
			link: false,
		})
		const changedFolder = temporaryFolder('dialecte-changed-')
		writeFiles({ root: changedFolder, files: { changed: `${SIZE_FILE}\0` } })
		const environment = {
			...machineOf(),
			[GATE_SCOPE_VARIABLES.changed]: join(changedFolder, 'changed'),
			[GATE_SCOPE_VARIABLES.tree]: 'b'.repeat(40),
			[GATE_SCOPE_VARIABLES.selection]: join(
				temporaryFolder('dialecte-selection-'),
				'selection.json',
			),
			[GATE_SCOPE_VARIABLES.base]: git({ root, args: ['rev-parse', 'HEAD~1'] }).trim(),
		}

		const output = JSON.parse(runRules({ cwd: root, argv: ['--json'], environment }).output) as {
			quality?: { base?: { source?: string } }
		}

		expect({
			faults: faultLinesOf({
				faults: schemaFaultsOf({
					value: output,
					schema: SCHEMA,
					schemas: { 'rules.schema.json': SCHEMA },
				}),
			}),
			source: output.quality?.base?.source,
		}).toEqual({ faults: [], source: 'gate' })
	})

	it('a missing key, a stranger key, a wrong type and a severity out of the list are each a fault', () => {
		const finding = {
			file: 'a.ts',
			line: 1,
			column: 1,
			rule: 'plan-tag',
			severity: 'error',
			message: 'text',
		}
		const whole = {
			files: ['a.ts'],
			errors: 1,
			warnings: 0,
			findings: [finding],
		}

		expect({
			whole: faultLinesOf({
				faults: schemaFaultsOf({
					value: whole,
					schema: SCHEMA,
					schemas: { 'rules.schema.json': SCHEMA },
				}),
			}),
			missing: faultLinesOf({
				faults: schemaFaultsOf({
					value: { files: [], errors: 0, warnings: 0 },
					schema: SCHEMA,
					schemas: { 'rules.schema.json': SCHEMA },
				}),
			}),
			stranger: faultLinesOf({
				faults: schemaFaultsOf({
					value: { ...whole, extra: 1 },
					schema: SCHEMA,
					schemas: { 'rules.schema.json': SCHEMA },
				}),
			}),
			strangerFindingKey: faultLinesOf({
				faults: schemaFaultsOf({
					value: { ...whole, findings: [{ ...finding, functionLine: 3 }] },
					schema: SCHEMA,
					schemas: { 'rules.schema.json': SCHEMA },
				}),
			}),
			type: faultLinesOf({
				faults: schemaFaultsOf({
					value: { ...whole, baseLine: 3 },
					schema: SCHEMA,
					schemas: { 'rules.schema.json': SCHEMA },
				}),
			}),
			severity: faultLinesOf({
				faults: schemaFaultsOf({
					value: { ...whole, findings: [{ ...finding, severity: 'info' }] },
					schema: SCHEMA,
					schemas: { 'rules.schema.json': SCHEMA },
				}),
			}),
		}).toEqual({
			whole: [],
			missing: ['$.findings: missing'],
			stranger: ['$.extra: unknown key'],
			strangerFindingKey: ['$.findings[0].functionLine: unknown key'],
			type: ['$.baseLine: not a string'],
			severity: ['$.findings[0].severity: not in enum'],
		})
	})
})
