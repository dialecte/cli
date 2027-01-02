/**
 * Every `*.schema.json` the cli ships stays inside the validator's subset (T-4).
 * @guard
 */
import { readdirSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'

import { schemaShapeFaultsOf } from './schema-faults.ts'

import { describe, expect, it } from 'vitest'

import type { JsonSchema, JsonSchemas } from './json-schema.types.ts'

const SOURCE_ROOT = join(import.meta.dirname, '..', '..')

/** Every `*.schema.json` below `src`, read into one map keyed by basename (listed with `node:fs`, not through the release code). */
function shippedSchemas(): JsonSchemas {
	const files = readdirSync(SOURCE_ROOT, { recursive: true, encoding: 'utf8' }).filter(
		function isSchemaFile(file) {
			return file.endsWith('.schema.json')
		},
	)
	return Object.fromEntries(
		files.map(function readSchema(file): [string, JsonSchema] {
			return [
				basename(file),
				JSON.parse(readFileSync(join(SOURCE_ROOT, file), 'utf8')) as JsonSchema,
			]
		}),
	)
}

describe('every shipped schema against the subset (T-4)', () => {
	it('every src/**/*.schema.json -> no schema fault', () => {
		const schemas = shippedSchemas()

		expect({
			names: Object.keys(schemas).sort(),
			faults: schemaShapeFaultsOf({ schemas }),
		}).toEqual({
			names: [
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
			],
			faults: [],
		})
	})
})
