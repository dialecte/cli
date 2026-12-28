/**
 * The faults of a `--json` output of the lot-status family against its schemas, read from the sources when the case
 * runs. Every checker answers `$: schema missing` when its schema file is not there and one fault line when the
 * check throws, so a case fails by its assertion, never by a read or a load.
 */
import { faultLinesOf, schemaFaultsOf } from '../src/factory/json-schema/schema-faults.ts'
import {
	DEF_CHECK_LABEL,
	LOT_ANSWER_SCHEMA,
	LOT_DESIGN_SCHEMA,
	LOT_KEEP_DECISION_SCHEMA,
	LOT_REPORT_KEPT_SCHEMA,
	LOT_STATUS_JSON_REFERENCE,
	LOT_STATUS_SCHEMA,
	RISK_LINE_SCHEMA,
	SCHEMA_MISSING_FAULT,
} from './lot-status-schema.constants.ts'
import { schemasOf } from './schema-closure.ts'

import type { CommandResult } from '../src/lib/command-result.types.ts'
import type { StatusJsonRun } from './lot-status-schema.types.ts'

/** The faults of `json` against the root of `lot-status.schema.json`: status, moved aside, damaged, error, usage. */
export function lotStatusFaultsOf(json: unknown): string[] {
	return faultsOfRoot({ json, root: LOT_STATUS_SCHEMA })
}

/** The faults of `json` against `lot-status.schema.json#/$defs/json`: the status alone. */
export function lotStatusJsonDefFaultsOf(json: unknown): string[] {
	const schemas = schemasOf({ root: LOT_STATUS_SCHEMA })
	if (schemas[LOT_STATUS_SCHEMA] === undefined) return [SCHEMA_MISSING_FAULT]
	const wrapper = { $ref: LOT_STATUS_JSON_REFERENCE }
	return faultsOf({
		json,
		schema: wrapper,
		schemas: { ...schemas, [DEF_CHECK_LABEL]: wrapper },
	})
}

/** The faults of `json` against the root of `lot-answer.schema.json`: answer, error, usage. */
export function lotAnswerFaultsOf(json: unknown): string[] {
	return faultsOfRoot({ json, root: LOT_ANSWER_SCHEMA })
}

/** The faults of `json` against the root of `lot-keep-decision.schema.json`: the keep decision, error. */
export function lotKeepDecisionFaultsOf(json: unknown): string[] {
	return faultsOfRoot({ json, root: LOT_KEEP_DECISION_SCHEMA })
}

/** The faults of `json` against the root of `lot-report-kept.schema.json`: the kept lots, error, usage. */
export function lotReportKeptFaultsOf(json: unknown): string[] {
	return faultsOfRoot({ json, root: LOT_REPORT_KEPT_SCHEMA })
}

/** The faults of `json` against the root of `lot-design.schema.json`: the design standing, error. */
export function lotDesignFaultsOf(json: unknown): string[] {
	return faultsOfRoot({ json, root: LOT_DESIGN_SCHEMA })
}

/** The faults of `json` against the root of `risk-line.schema.json`: an effort line or a derived line. */
export function riskLineFaultsOf(json: unknown): string[] {
	return faultsOfRoot({ json, root: RISK_LINE_SCHEMA })
}

/** A command's exit code, its output read as JSON (undefined when it is not) and the faults of that document. */
export function statusJsonOf(result: CommandResult): StatusJsonRun {
	try {
		const json: unknown = JSON.parse(result.output)
		return { exitCode: result.exitCode, json, faults: lotStatusFaultsOf(json) }
	} catch {
		return {
			exitCode: result.exitCode,
			json: undefined,
			faults: ['$: output is not JSON'],
		}
	}
}

function faultsOfRoot(params: { json: unknown; root: string }): string[] {
	const schemas = schemasOf({ root: params.root })
	const schema = schemas[params.root]
	if (schema === undefined) return [SCHEMA_MISSING_FAULT]
	return faultsOf({ json: params.json, schema, schemas })
}

function faultsOf(params: {
	json: unknown
	schema: Record<string, unknown>
	schemas: Record<string, Record<string, unknown>>
}): string[] {
	try {
		return faultLinesOf({
			faults: schemaFaultsOf({
				value: params.json,
				schema: params.schema,
				schemas: params.schemas,
			}),
		})
	} catch (error) {
		return [`$: ${String(error)}`]
	}
}
