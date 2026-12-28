/**
 * Suite guard (vitest `globalSetup`): in CI, a run that makes, rewrites or removes a record in the checkout's git
 * folders fails. A local run is not checked, a tdd run included (it sets `CI`): a gate, a hook or another run writes
 * there during it.
 */
import { join } from 'node:path'

import { REPORT_ENVIRONMENT_VARIABLE } from '../../src/lib/tdd/tdd.constants.ts'
import {
	RECORDS_CHANGED_PREFIX,
	RECORDS_NOT_COMPARED_PREFIX,
	RECORDS_UNCHANGED_LINE,
} from './checkout-records.constants.ts'
import { changedRecords, recordFingerprints } from './checkout-records.ts'

/**
 * Reads the records of the checkout at `root` when `environment` has a non-empty `CI` and names no tdd report file;
 * returns the teardown that reads them again and prints what it found. Neither throws: a fault is printed and sets
 * `process.exitCode` to 1.
 */
export function guardCheckoutRecords(params: {
	root: string
	environment: NodeJS.ProcessEnv
}): (() => void) | undefined {
	if (!params.environment.CI) return undefined
	// tdd sets CI for its runs on a person's machine, where other lanes write their records into the common git folder
	// during them: a run that names a tdd report file is not checked
	if (params.environment[REPORT_ENVIRONMENT_VARIABLE]) return undefined
	let before: Record<string, string>
	try {
		before = recordFingerprints(params)
	} catch (error) {
		reportNotCompared({ error })
		return undefined
	}

	// vitest runs the teardowns in reverse with no catch between them: a throw would skip the temporary folder's guard
	return function compareCheckoutRecords() {
		try {
			const changed = changedRecords({ before, after: recordFingerprints(params) })
			if (changed.length === 0) {
				console.log(RECORDS_UNCHANGED_LINE)
				return
			}
			console.error(`${RECORDS_CHANGED_PREFIX}${changed.join(', ')}`)
			process.exitCode = 1
		} catch (error) {
			reportNotCompared({ error })
		}
	}
}

export default function setupCheckoutRecordsGuard(): (() => void) | undefined {
	return guardCheckoutRecords({
		root: join(import.meta.dirname, '..', '..'),
		environment: process.env,
	})
}

/** A reading that failed: printed, and the run fails. */
function reportNotCompared(params: { error: unknown }): void {
	const { error } = params
	const message = error instanceof Error ? error.message : String(error)
	// git's failure spans lines (the command, then what git said): joined, the report is one line
	const reason = message.trim().replace(/\s*[\r\n]+\s*/g, ' ')
	console.error(`${RECORDS_NOT_COMPARED_PREFIX}${reason}`)
	process.exitCode = 1
}
