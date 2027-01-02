/**
 * The schemas the build ships: found under src/, copied to dist/schemas, present in the packed file list.
 * @guard
 */
import { spawnSync } from 'node:child_process'
import { copyFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { packedFilesOf } from '../../../test/npm-pack-files.ts'
import { temporaryFolder, writeFiles } from '../../../test/scratch-repository.ts'
import { NPM_PACK_CASE_TIMEOUT } from '../../../test/test-timing.constants.ts'
import { thrownBy } from '../../../test/thrown-by.ts'
import { copyShippedSchemas, shippedSchemaFilesOf } from './shipped-schemas.ts'

import { describe, expect, it } from 'vitest'

const CLI_ROOT = join(import.meta.dirname, '..', '..', '..')

const SCHEMA_NAMES = [
	'ci-record.schema.json',
	'config-list.schema.json',
	'config-yml.schema.json',
	'dialecterc-local.schema.json',
	'dialecterc.schema.json',
	'handoff-1.schema.json',
	'judgement-answer.schema.json',
	'judgement-run-1.schema.json',
	'keep-decision.schema.json',
	'lot-answer.schema.json',
	'lot-design.schema.json',
	'lot-exit.schema.json',
	'lot-keep-decision.schema.json',
	'lot-renew.schema.json',
	'lot-report-kept.schema.json',
	'lot-risk.schema.json',
	'lot-session.schema.json',
	'lot-settings.schema.json',
	'lot-stats.schema.json',
	'lot-status.schema.json',
	'orchestrate-gather.schema.json',
	'orchestrate-lanes.schema.json',
	'orchestrate-person-lines.schema.json',
	'orchestrate-status.schema.json',
	'orchestrator-event.schema.json',
	'orchestrator-state.schema.json',
	'pinned-agent.schema.json',
	'policy.schema.json',
	'prime.schema.json',
	'record-envelope.schema.json',
	'risk-line.schema.json',
	'rules.schema.json',
	'runner.schema.json',
	'scope-change.schema.json',
	'station-skip.schema.json',
]

/** The basenames of the listing of `root`, or what the listing threw (so a stub fails inside the assertion). */
function shippedNamesOf(root: string): string[] | string {
	try {
		return shippedSchemaFilesOf({ root }).map((file) => basename(file))
	} catch (error) {
		return String(error)
	}
}

/** `text` with every regular-expression character escaped (a win32 path holds backslashes). */
function escapedForRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

describe('shippedSchemaFilesOf', () => {
	it('the real src/ → the shipped schemas, sorted', () => {
		expect(shippedNamesOf(CLI_ROOT)).toEqual(SCHEMA_NAMES)
	})

	it('two schemas with one basename → refused, naming both', () => {
		const root = temporaryFolder('dialecte-schemas-')
		writeFiles({
			root,
			files: { 'src/a/same.schema.json': '{}', 'src/b/same.schema.json': '{}' },
		})

		const error = thrownBy(() => shippedSchemaFilesOf({ root }))

		expect([error?.message].map((message) => message ?? '')).toEqual([
			expect.stringMatching(
				new RegExp(
					`${escapedForRegExp('src/a/same.schema.json')}.*${escapedForRegExp('src/b/same.schema.json')}`,
					's',
				),
			),
		])
	})
})

describe('copyShippedSchemas', () => {
	it(
		'a scratch package with the real package.json files field → npm pack lists dist/schemas/<each>',
		{ timeout: NPM_PACK_CASE_TIMEOUT },
		() => {
			const folder = temporaryFolder('dialecte-pack-')
			copyFileSync(join(CLI_ROOT, 'package.json'), join(folder, 'package.json'))

			expect(() =>
				copyShippedSchemas({ root: CLI_ROOT, outDir: join(folder, 'dist') }),
			).not.toThrow()
			const packed = spawnSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
				cwd: folder,
				encoding: 'utf8',
				shell: process.platform === 'win32',
			})
			const listed = packedFilesOf(packed.stdout)

			expect(SCHEMA_NAMES.map((name) => listed.includes(`dist/schemas/${name}`))).toEqual(
				SCHEMA_NAMES.map(() => true),
			)
		},
	)
})
