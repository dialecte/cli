import { execFileSync } from 'node:child_process'

import { isWriterConfirmed } from '../../lib/pid-lock.ts'
import { sampleProcessTree } from '../../lib/progress/process-tree.ts'

import type { ProcessRecord, ProcessRecordParams, RecordedProcess } from './process-record.types.ts'

/**
 * The record of the agent's process tree (design SO4-A section 4): each pid seen at a sample is kept with its
 * start time, the first reading winning, a pid whose start time cannot be read is not kept. Once the agent exited
 * nothing is sampled: its root pid may be reused.
 */
export function processRecordOf(params: ProcessRecordParams): ProcessRecord {
	const { rootPid, hasExited, startTimeOf } = params
	const known = new Map<number, RecordedProcess>()

	function stillOurs(each: RecordedProcess): boolean {
		return isWriterConfirmed({
			writer: { pid: each.pid, started: each.started },
			check: { startTimeOf },
		})
	}

	return {
		sample() {
			if (rootPid === undefined || hasExited()) return
			for (const seen of sampleProcessTree({ rootPid }) ?? []) {
				if (known.has(seen.pid)) continue
				const started = startTimeOf(seen.pid)
				if (started !== undefined)
					known.set(seen.pid, { pid: seen.pid, started, command: seen.command })
			}
		},
		recorded: () => [...known.values()],
		alive: () => [...known.values()].filter(stillOurs),
	}
}

/** The process group of a pid as one `ps` reading; undefined when it cannot be read. */
export function processGroupOf(params: { pid: number }): number | undefined {
	try {
		const text = execFileSync('ps', ['-o', 'pgid=', '-p', String(params.pid)], { encoding: 'utf8' })
		const group = Number.parseInt(text.trim(), 10)
		return Number.isNaN(group) ? undefined : group
	} catch {
		return undefined
	}
}
