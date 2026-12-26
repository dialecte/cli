/** A reference from a repository not private to one not known public is never made (X1-X3). */
import {
	NOTE_DRAFT,
	QUIET_CHECKS,
	REFERENCE_REF,
	TEST_KINDS,
	testKindSchemaOf,
} from './__tests__/test-kinds.constants.ts'
import { composeRecord } from './compose-record.ts'

import { describe, expect, it } from 'vitest'

import type {
	ComposeRecordParams,
	ComposeRecordResult,
	RecordDraft,
	Repositories,
} from './records.types.ts'

const RECORD = '01MAS3HPG0000G40R40M30E209'
const TARGET = '01MAS3HPG0ZZZZZZZZZZZZZZZZ'

const REFUSED = {
	field: 'body.link.repository',
	why: 'a repository not known public cannot be referred to from one not declared private',
}

function linkDraft(link: Record<string, unknown>): RecordDraft {
	return { ...NOTE_DRAFT, kind: 'link', body: { link } }
}

function paramsOf(params: {
	link: Record<string, unknown>
	own: Repositories['own']
	target: Repositories['own']
}): ComposeRecordParams {
	const { link, own, target } = params
	return {
		draft: linkDraft(link),
		registry: TEST_KINDS,
		checks: QUIET_CHECKS,
		repositories: {
			own,
			visibilityOf: function declared(identity) {
				return identity === TARGET ? target : undefined
			},
		},
	}
}

/** A local kind that holds a reference. */
const PIN_KINDS = {
	pin: {
		1: testKindSchemaOf({
			kind: 'pin',
			version: 1,
			visibility: 'local',
			body: {
				type: 'object',
				additionalProperties: false,
				properties: { link: REFERENCE_REF },
			},
		}),
	},
}

/** The body of a composed record, or the refusal whole. */
function answerOf(composed: ComposeRecordResult): unknown {
	return composed.ok ? { ok: true, body: composed.record.body } : composed
}

describe('composeRecord and references', () => {
	it.each<{ own: Repositories['own']; target: Repositories['own']; word: 'public' | 'private' }>([
		{ own: 'public', target: 'public', word: 'public' },
		{ own: 'private', target: 'public', word: 'public' },
		{ own: 'private', target: 'private', word: 'private' },
		{ own: 'private', target: undefined, word: 'private' },
		{ own: undefined, target: 'public', word: 'public' },
	])('X1: own $own, target $target → refused false', ({ own, target, word }) => {
		const link = { record: RECORD, repository: TARGET, repositoryVisibility: word }

		expect(answerOf(composeRecord(paramsOf({ link, own, target })))).toEqual({
			ok: true,
			body: { link },
		})
	})

	it.each<{ own: Repositories['own']; target: Repositories['own'] }>([
		{ own: 'public', target: 'private' },
		{ own: 'public', target: undefined },
		{ own: undefined, target: 'private' },
		{ own: undefined, target: undefined },
	])('X1: own $own, target $target → refused true', ({ own, target }) => {
		const link = { record: RECORD, repository: TARGET, repositoryVisibility: 'private' }

		expect(answerOf(composeRecord(paramsOf({ link, own, target })))).toEqual({
			ok: false,
			faults: [REFUSED],
		})
	})

	it.each<{ target: Repositories['own'] }>([{ target: 'private' }, { target: undefined }])(
		'X1: a stored word public for a target declared $target → refused, the word is not the target’s',
		({ target }) => {
			const link = { record: RECORD, repository: TARGET, repositoryVisibility: 'public' }

			expect(answerOf(composeRecord(paramsOf({ link, own: 'private', target })))).toEqual({
				ok: false,
				faults: [
					{
						field: 'body.link.repositoryVisibility',
						why: 'not what the target repository declares (private when not known)',
					},
				],
			})
		},
	)

	it('X1: a stored word private for a public target → refused, the word is not the target’s', () => {
		const link = { record: RECORD, repository: TARGET, repositoryVisibility: 'private' }

		expect(answerOf(composeRecord(paramsOf({ link, own: 'private', target: 'public' })))).toEqual({
			ok: false,
			faults: [
				{
					field: 'body.link.repositoryVisibility',
					why: 'not what the target repository declares (private when not known)',
				},
			],
		})
	})

	it('X1: a local record, own public, target private → refused as a shared one', () => {
		const link = { record: RECORD, repository: TARGET, repositoryVisibility: 'private' }
		const params = paramsOf({ link, own: 'public', target: 'private' })
		const draft = { ...params.draft, kind: 'pin' }

		expect(answerOf(composeRecord({ ...params, draft, registry: PIN_KINDS }))).toEqual({
			ok: false,
			faults: [REFUSED],
		})
	})

	it.each<{ own: Repositories['own'] }>([
		{ own: 'public' },
		{ own: 'private' },
		{ own: undefined },
	])('X2: a reference with no repository, own $own → composed', ({ own }) => {
		const link = { record: RECORD }

		expect(answerOf(composeRecord(paramsOf({ link, own, target: undefined })))).toEqual({
			ok: true,
			body: { link },
		})
	})

	it.each([
		{
			name: 'a repository without its visibility',
			link: { record: RECORD, repository: TARGET },
			fault: { field: 'body.link', why: 'missing repositoryVisibility, required by repository' },
		},
		{
			name: 'a visibility without its repository',
			link: { record: RECORD, repositoryVisibility: 'public' },
			fault: { field: 'body.link', why: 'missing repository, required by repositoryVisibility' },
		},
		{
			name: 'a name in place of the repository’s id',
			link: { record: RECORD, repository: 'a-repository', repositoryVisibility: 'private' },
			fault: { field: 'body.link.repository', why: 'does not match pattern' },
		},
		{
			name: 'a natural key in place of the record’s id',
			link: { record: '0001-a-lot' },
			fault: { field: 'body.link.record', why: 'does not match pattern' },
		},
	])('X3: $name → refused by the schema', ({ link, fault }) => {
		expect(answerOf(composeRecord(paramsOf({ link, own: 'private', target: undefined })))).toEqual({
			ok: false,
			faults: [fault],
		})
	})
})
