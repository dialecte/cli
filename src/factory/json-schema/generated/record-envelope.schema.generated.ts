// Generated from record-envelope.schema.json by npm run schema:generate. Do not edit.

/** The envelope every factory record holds */
export type RecordEnvelope = {
	envelope: 1
	id: RecordEnvelopeId
	kind: string
	kindVersion: number
	subject: {
		kind: string
		id: string
	}
	author: {
		actor: string
		onBehalfOf?: string
		via: {
			runner: 'host' | 'acp' | 'print'
			servedTier?: 'fast' | 'standard' | 'strong' | 'frontier' | 'unknown'
			sessionTag?: string
		} | null
	}
	writtenAt: string
	parents: readonly RecordEnvelopeId[]
	supersedes: readonly RecordEnvelopeId[]
	visibility: 'local' | 'shared'
	body: {
		[key: string]: unknown
	}
}

export type RecordEnvelopeId = string

export type RecordEnvelopePath = string

export type RecordEnvelopeReference = {
	record: RecordEnvelopeId
	repository?: RecordEnvelopeId
	repositoryVisibility?: 'public' | 'private'
}

export type RecordEnvelopeText = string
