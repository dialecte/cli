/** The bodies of one run's two records, and how they stand in December's stream. */
import { readStream } from '../../records/read-stream.ts'
import { FILE_HASH, HEAD, KIND_HASH } from './judgement-kit.ts'

import type { JudgementRunBody, KeptRun } from '../judgement-run-record.types.ts'

export const DECEMBER_REF = 'refs/atelier-local/runs/2026-12'

export const STARTED_BODY: JudgementRunBody = {
	judgement: 'design-facts',
	kindHash: KIND_HASH,
	side: 'lot',
	inputs: [
		{ what: 'file', hash: FILE_HASH },
		{ what: 'head', hash: HEAD },
	],
	askedTier: 'standard',
}

export const ENDED_BODY: JudgementRunBody = {
	...STARTED_BODY,
	end: {
		state: 'answered',
		servedModels: ['model-s'],
		tokens: {
			input: 100,
			output: 200,
			cacheRead: 300,
			cacheWrite: 400,
			total: 1000,
		},
		exactness: 'exact',
	},
}

/** The records of December's stream in a repository, as stored; the fault of a read as it is. */
export function decemberOf(params: { root: string }) {
	const { root } = params
	const read = readStream({
		root,
		stream: 'runs/2026-12',
		visibility: 'local',
	})
	return read.ok ? read.records.map(({ value }) => value) : read.faults
}

/** The whole record of a kept run. */
export function recordOf(params: {
	kept: KeptRun
	at: string
	body: JudgementRunBody
	supersedes?: readonly string[]
}) {
	const { kept, at, body, supersedes = [] } = params
	return {
		envelope: 1,
		id: kept.id,
		kind: 'judgement-run',
		kindVersion: 1,
		subject: { kind: 'runs', id: kept.month },
		author: { actor: 'role:runner', via: null },
		writtenAt: at,
		parents: [],
		supersedes,
		visibility: 'local',
		body,
	}
}
