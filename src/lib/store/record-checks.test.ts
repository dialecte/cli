/**
 * A record field that must be one of a set of names is one only as a string: an array holding the name reads damaged.
 */
import { questionOf, transitionOf } from '../../../test/store-records.ts'
import { entryDamageOf, transitionDamageOf } from './record-checks.ts'
import { RECORD_DAMAGE_REASONS } from './store.constants.ts'

import { describe, expect, it } from 'vitest'

import type { StoreEntry } from '../handover/handover.types.ts'
import type { Transition } from './store.types.ts'

/** A question transition whose audience is a list holding `caller`, as a hand edit would leave it. */
const LISTED_AUDIENCE = {
	...transitionOf({ seq: 2, kind: 'question' }),
	question: { ...questionOf(1), audience: ['caller'] },
} as unknown as Transition

/** A registry entry whose state is a list holding `pending`. */
const LISTED_STATE = {
	name: '0001-repo-branch',
	folder: '',
	branch: '',
	worktree: '',
	written: '',
	state: ['pending'],
} as unknown as StoreEntry

describe('a record field that is no string', () => {
	it.each([
		{
			title: "a question audience ['caller']",
			damageOf: () => transitionDamageOf(LISTED_AUDIENCE),
			reason: RECORD_DAMAGE_REASONS.audience,
		},
		{
			title: "a registry entry state ['pending']",
			damageOf: () => entryDamageOf(LISTED_STATE),
			reason: RECORD_DAMAGE_REASONS.entryState,
		},
	])('$title -> reads damaged', ({ damageOf, reason }) => {
		expect(damageOf()).toBe(reason)
	})
})
