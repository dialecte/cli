/** A record about the runs of a month is kept in that month's own stream, and a local one stays in the repository. */
import {
	TIME,
	appendParamsOf,
	atelierRefsOf,
	commitCountOf,
	git,
	idOf,
	stampOf,
	temporaryFolder,
	temporaryRepository,
} from './__tests__/record-repository.ts'
import {
	NOTE_DRAFT,
	PRIVATE_REPOSITORIES,
	QUIET_CHECKS,
	testKindSchemaOf,
} from './__tests__/test-kinds.constants.ts'
import { appendRecord } from './append-record.ts'
import { composeRecord } from './compose-record.ts'

import { describe, expect, it } from 'vitest'

import type { KindRegistry } from './records.types.ts'

const MONTH_STREAM = 'runs/2026-12'
const MONTH_REF = `refs/atelier-local/${MONTH_STREAM}`

/** A local kind about the runs of a month, so that the store's rows need no shipped kind. */
const RUN_KINDS: KindRegistry = {
	tally: {
		1: {
			...testKindSchemaOf({
				kind: 'tally',
				version: 1,
				visibility: 'local',
				body: { type: 'object', additionalProperties: false },
			}),
			properties: {
				kind: { const: 'tally' },
				kindVersion: { const: 1 },
				visibility: { const: 'local' },
				subject: { type: 'object', properties: { kind: { const: 'runs' } } },
				body: { type: 'object', additionalProperties: false },
			},
		},
	},
}

/** A tally of `month`, appended to December's stream. */
function appendTallyOf(params: { root: string; month: string }) {
	const { root, month } = params
	return appendRecord({
		...appendParamsOf(root),
		stream: MONTH_STREAM,
		kind: 'tally',
		registry: RUN_KINDS,
		compose: function compose() {
			return composeRecord({
				draft: {
					...NOTE_DRAFT,
					stamp: stampOf(1, TIME),
					kind: 'tally',
					subject: { kind: 'runs', id: month },
					body: {},
				},
				registry: RUN_KINDS,
				checks: QUIET_CHECKS,
				repositories: PRIVATE_REPOSITORIES,
			})
		},
	})
}

/** A repository whose `main` is pushed to a remote of its own. */
function repositoryWithRemote(): { root: string; remote: string } {
	const remote = temporaryFolder()
	// dialecte-allow raw-git-repository: the factory's tests may not import the helpers outside it; nothing is committed in it
	git(remote, ['init', '--quiet', '--bare'])
	const root = temporaryRepository()
	git(root, ['remote', 'add', 'origin', remote])
	git(root, ['push', '--quiet', 'origin', 'main'])
	return { root, remote }
}

describe('appendRecord of a record about the runs of a month', () => {
	it('a local record about the runs of a month → one commit on its local ref, no shared ref', () => {
		const root = temporaryRepository()

		expect(appendTallyOf({ root, month: '2026-12' })).toEqual({
			ok: true,
			record: expect.objectContaining({ id: idOf(1), visibility: 'local' }),
			ref: MONTH_REF,
		})
		expect(commitCountOf(root, MONTH_REF)).toBe(1)
		expect(atelierRefsOf(root)).toMatch(new RegExp(`^${MONTH_REF} [0-9a-f]+\n$`))
	})

	it('a record about another month than its stream → refused at subject, no ref', () => {
		const root = temporaryRepository()

		expect(appendTallyOf({ root, month: '2026-11' })).toEqual({
			ok: false,
			faults: [{ field: 'subject', why: 'a subject of another stream' }],
		})
		expect(atelierRefsOf(root)).toBe('')
	})

	it('a repository with a remote, a run recorded → the remote’s refs as before', () => {
		const { root, remote } = repositoryWithRemote()
		const before = git(remote, ['for-each-ref'])

		expect(appendTallyOf({ root, month: '2026-12' }).ok).toBe(true)
		expect(git(remote, ['for-each-ref'])).toBe(before)
	})
})
