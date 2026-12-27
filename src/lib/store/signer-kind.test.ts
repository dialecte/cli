/**
 * What a signer reads as (SGN-1 D2): a signer one of whose whole words (split on `-`, `_`, space, `.`) is an agent or
 * station word is a lot session, never by a substring; a person's name stays a person.
 */
import { createScratchRepository } from '../../../test/scratch-repository.ts'
import { signerKindOf, signerRefusalOf } from './signer-rules.ts'

import { describe, expect, it } from 'vitest'

describe('signerKindOf - a whole word of the closed list is a session, a person stays one', () => {
	it.each([
		{ by: 'implementer-1c', kind: 'session' },
		{ by: 'claude', kind: 'session' },
		{ by: 'Claude', kind: 'session' },
		{ by: 'lot-orch-2', kind: 'session' },
		{ by: 'agent-7', kind: 'session' },
		{ by: 'critic', kind: 'session' },
		{ by: 'independent-verifier', kind: 'session' },
		{ by: 'lane_3', kind: 'session' },
		{ by: 'my.session', kind: 'session' },
		{ by: 'Lot Orch', kind: 'session' },
		{ by: 'michelguerin', kind: 'person' },
		{ by: 'm.guerin', kind: 'person' },
		{ by: 'user', kind: 'person' },
		{ by: 'Michel Guerin', kind: 'person' },
		{ by: 'Charlotte', kind: 'person' },
		{ by: 'orchestrator', kind: 'orchestrator' },
	])('$by -> $kind', ({ by, kind }) => {
		const root = createScratchRepository()

		expect([
			signerKindOf({ by }),
			signerRefusalOf({ form: 'plan.mark', by, cwd: root, root }) === undefined,
		]).toEqual([kind, kind !== 'session'])
	})
})

describe('signerKindOf - a name holding the word orchestrator is an agent label', () => {
	it.each([
		{ by: 'orchestrator-4', kind: 'session' },
		{ by: 'cli-orchestrator', kind: 'session' },
	])('$by -> $kind', ({ by, kind }) => {
		const root = createScratchRepository()

		expect([
			signerKindOf({ by }),
			signerRefusalOf({ form: 'plan.mark', by, cwd: root, root }) === undefined,
		]).toEqual([kind, kind !== 'session'])
	})
})
