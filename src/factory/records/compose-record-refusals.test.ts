/** A draft that breaks the envelope or its kind gives every fault at once and no record (F1, F2). */
import {
	NOTE_DRAFT,
	PRIVATE_REPOSITORIES,
	QUIET_CHECKS,
	TEST_KINDS,
} from './__tests__/test-kinds.constants.ts'
import { composeRecord } from './compose-record.ts'

import { describe, expect, it } from 'vitest'

import type {
	ComposeRecordParams,
	ComposeRecordResult,
	RecordDraft,
	RecordFault,
} from './records.types.ts'

const AGENT = { actor: 'role:builder', onBehalfOf: 'role:lot-session', via: { runner: 'host' } }

/** The draft with other parts, well typed or not. */
function draftWith(parts: Record<string, unknown>): RecordDraft {
	return { ...NOTE_DRAFT, ...parts } as RecordDraft
}

function paramsOf(draft: RecordDraft): ComposeRecordParams {
	return {
		draft,
		registry: TEST_KINDS,
		checks: QUIET_CHECKS,
		repositories: PRIVATE_REPOSITORIES,
	}
}

/** The whole answer, its faults sorted by field: a record beside faults would show. */
function sortedByField(composed: ComposeRecordResult): unknown {
	if (composed.ok) return composed
	return {
		...composed,
		faults: [...composed.faults].sort(function byField(left, right) {
			return left.field.localeCompare(right.field)
		}),
	}
}

describe('composeRecord refusals', () => {
	it.each<{ name: string; parts: Record<string, unknown>; fault: RecordFault }>([
		{
			name: 'F1: an unknown kind',
			parts: { kind: 'letter' },
			fault: { field: 'kind', why: 'unknown kind' },
		},
		{
			name: 'F1: a subject kind the kind does not take',
			parts: { subject: { kind: 'plan', id: '0001-a-lot' } },
			fault: { field: 'subject.kind', why: 'not in enum' },
		},
		{
			name: 'F1: a missing body field',
			parts: { body: {} },
			fault: { field: 'body.title', why: 'missing' },
		},
		{
			name: 'F1: an unknown body field',
			parts: { body: { title: 'A note', extra: 1 } },
			fault: { field: 'body.extra', why: 'unknown key' },
		},
		{
			name: 'F1: visibility in the draft',
			parts: { visibility: 'local' },
			fault: { field: 'visibility', why: 'set by the kind, not by a draft' },
		},
		{
			name: 'F1: a kind version in the draft',
			parts: { kindVersion: 7 },
			fault: { field: 'kindVersion', why: 'unknown key' },
		},
		{
			name: 'F1: an agent with nobody it acts for',
			parts: { author: { actor: 'role:builder', via: { runner: 'host' } } },
			fault: { field: 'author.onBehalfOf', why: 'missing, required when via is not null' },
		},
		{
			name: 'F1: a subject id with a slash',
			parts: { subject: { kind: 'lot', id: 'a/b' } },
			fault: { field: 'subject.id', why: 'does not match pattern' },
		},
		{
			name: 'F1: a subject id with a space',
			parts: { subject: { kind: 'lot', id: 'a b' } },
			fault: { field: 'subject.id', why: 'does not match pattern' },
		},
		{
			name: 'F1: an actor that is no role',
			parts: { author: { actor: 'builder', via: null } },
			fault: { field: 'author.actor', why: 'does not match pattern' },
		},
		{
			name: 'F1: a runner outside its form',
			parts: { author: { ...AGENT, via: { runner: 'shell' } } },
			fault: { field: 'author.via.runner', why: 'not in enum' },
		},
		{
			name: 'F1: a served tier outside its form',
			parts: { author: { ...AGENT, via: { runner: 'host', servedTier: 'best' } } },
			fault: { field: 'author.via.servedTier', why: 'not in enum' },
		},
		{
			name: 'F1: a session tag outside its form',
			parts: { author: { ...AGENT, via: { runner: 'host', sessionTag: 'abc' } } },
			fault: { field: 'author.via.sessionTag', why: 'does not match pattern' },
		},
		{
			name: 'F1: an agent pin',
			parts: { author: { ...AGENT, agentPin: 'a-pin' } },
			fault: { field: 'author.agentPin', why: 'unknown key' },
		},
		{
			name: 'F1: a parent that is no record id',
			parts: { parents: ['the-first-one'] },
			fault: { field: 'parents[0]', why: 'does not match pattern' },
		},
		{
			name: 'F1: an actor with text before its role',
			parts: { author: { actor: 'xrole:builder', via: null } },
			fault: { field: 'author.actor', why: 'does not match pattern' },
		},
		{
			name: 'F1: a session tag of seventeen digits',
			parts: { author: { ...AGENT, via: { runner: 'host', sessionTag: '0123456789abcdef0' } } },
			fault: { field: 'author.via.sessionTag', why: 'does not match pattern' },
		},
	])('$name → refused, naming the field, no record', ({ parts, fault }) => {
		expect(sortedByField(composeRecord(paramsOf(draftWith(parts))))).toEqual({
			ok: false,
			faults: [fault],
		})
	})

	it('F2: a draft with several faults → all at once', () => {
		const draft = draftWith({
			subject: { kind: 'lot', id: 'a/b' },
			author: { actor: 'builder', via: { runner: 'host' } },
			body: {},
		})

		expect(sortedByField(composeRecord(paramsOf(draft)))).toEqual({
			ok: false,
			faults: [
				{ field: 'author.actor', why: 'does not match pattern' },
				{ field: 'author.onBehalfOf', why: 'missing, required when via is not null' },
				{ field: 'body.title', why: 'missing' },
				{ field: 'subject.id', why: 'does not match pattern' },
			],
		})
	})
})
