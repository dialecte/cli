/** The gather of the open change requests: a fake host records each call, no real `gh`. */
import { mkdirSync, realpathSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'

import { schemasOf } from '../../../test/schema-closure.ts'
import { createScratchRepository, temporaryFolder } from '../../../test/scratch-repository.ts'
import { schemaFaultsOf } from '../../factory/json-schema/schema-faults.ts'
import { gatherChangeRequests } from './gather-change-requests.ts'

import { describe, expect, it } from 'vitest'

import type {
	ChangeRequestChecks,
	HostAdapter,
	HostRefusal,
	ListedChangeRequest,
} from '../host/host.types.ts'

const SCHEMA_NAME = 'orchestrate-gather.schema.json'

const NINE: ListedChangeRequest = {
	number: 9,
	url: 'https://host.test/pull/9',
	title: 'feat: nine',
	draft: true,
	head: 'listed9',
	branch: 'feat/nine',
	base: 'main',
}

const TEN: ListedChangeRequest = {
	number: 10,
	url: 'https://host.test/pull/10',
	title: 'feat: ten',
	draft: false,
	head: 'listed10',
	branch: 'feat/ten',
	base: 'feat/nine',
}

/** The head moved after the list read, a check with a run and a page. */
const CHECKS_NINE: ChangeRequestChecks = {
	head: 'pushed9',
	state: 'failing',
	failing: ['Check'],
	pending: [],
	checks: [{ name: 'Check', outcome: 'failing', run: '7', url: 'https://host.test/runs/7' }],
}

const CHECKS_TEN: ChangeRequestChecks = {
	head: 'listed10',
	state: 'pending',
	failing: [],
	pending: ['Test'],
	checks: [{ name: 'Test', outcome: 'pending' }],
}

/** The document of the two, `repository` apart. */
const ENTRIES = [
	{ ...NINE, head: 'pushed9', queued: false, checks: CHECKS_NINE },
	{ ...TEN, queued: true, checks: CHECKS_TEN },
]

type Read = 'list' | 'checks 9' | 'queued 9' | 'checks 10' | 'queued 10'

/** A host holding `open`, recording each call with its root; the read named `refused` answers its refusal. */
function fakeHost(params: { open?: ListedChangeRequest[]; refused?: Read }) {
	const calls: string[] = []
	const roots: string[] = []
	function answer<Answer>(call: { read: Read; root: string; value: Answer }): Answer | HostRefusal {
		calls.push(call.read)
		roots.push(call.root)
		return params.refused === call.read ? { refusal: `gh: ${call.read} refused` } : call.value
	}
	const reads: Pick<HostAdapter, 'listOpenChangeRequests' | 'readChecks' | 'readQueued'> = {
		listOpenChangeRequests: ({ root }) =>
			answer({ read: 'list', root, value: params.open ?? [NINE, TEN] }),
		readChecks: ({ root, number }) =>
			answer({
				read: `checks ${number}` as Read,
				root,
				value: number === 9 ? CHECKS_NINE : CHECKS_TEN,
			}),
		readQueued: ({ root, number }) =>
			answer({ read: `queued ${number}` as Read, root, value: { queued: number === 10 } }),
	}
	return { host: reads as HostAdapter, calls, roots }
}

/** What the gather answers, or `{ threw }` so a throw is an assertion failure. */
function gathered(params: { root: string; host: HostAdapter }): unknown {
	try {
		return gatherChangeRequests(params)
	} catch (error) {
		return { threw: error instanceof Error ? error.message : String(error) }
	}
}

/** The kind and path of each fault of `value` against the gather's schema, or why it cannot be checked. */
function faultsOf(value: unknown): unknown {
	try {
		const schemas = schemasOf({ root: SCHEMA_NAME })
		return schemaFaultsOf({ value, schema: schemas[SCHEMA_NAME], schemas }).map((fault) => ({
			kind: fault.kind,
			path: fault.path,
		}))
	} catch (error) {
		return { threw: error instanceof Error ? error.message : String(error) }
	}
}

describe('gatherChangeRequests', () => {
	it('two open → the document: listed fields, head and checks from the checks read, queued from the queue read', () => {
		const root = temporaryFolder('dialecte-gather-')
		const { host } = fakeHost({})

		expect(gathered({ root, host })).toStrictEqual({
			schema: 1,
			repository: realpathSync.native(root),
			changeRequests: ENTRIES,
		})
	})

	it('two open → the list, then checks and queue of each by number, all of that root', () => {
		const root = temporaryFolder('dialecte-gather-')
		const { host, calls, roots } = fakeHost({})

		gathered({ root, host })

		expect([calls, roots]).toEqual([
			['list', 'checks 9', 'queued 9', 'checks 10', 'queued 10'],
			[root, root, root, root, root],
		])
	})

	it('two open → a document with no schema fault', () => {
		const { host } = fakeHost({})

		const document = gathered({ root: temporaryFolder('dialecte-gather-'), host })

		expect(faultsOf(document)).toEqual([])
	})

	it('none open → an empty list after the one list read', () => {
		const root = temporaryFolder('dialecte-gather-')
		const { host, calls } = fakeHost({ open: [] })

		expect([gathered({ root, host }), calls]).toEqual([
			{ schema: 1, repository: realpathSync.native(root), changeRequests: [] },
			['list'],
		])
	})

	it.each([
		{ refused: 'list', calls: ['list'] },
		{ refused: 'checks 9', calls: ['list', 'checks 9'] },
		{ refused: 'queued 9', calls: ['list', 'checks 9', 'queued 9'] },
		{ refused: 'checks 10', calls: ['list', 'checks 9', 'queued 9', 'checks 10'] },
		{ refused: 'queued 10', calls: ['list', 'checks 9', 'queued 9', 'checks 10', 'queued 10'] },
	] satisfies { refused: Read; calls: Read[] }[])(
		'the $refused read refused → that refusal, no call after it',
		({ refused, calls }) => {
			const fake = fakeHost({ refused })
			const root = temporaryFolder('dialecte-gather-')

			expect([gathered({ root, host: fake.host }), fake.calls]).toStrictEqual([
				{ refusal: `gh: ${refused} refused` },
				calls,
			])
		},
	)

	it('a root that is gone, its list refused → the refusal, nothing thrown', () => {
		const root = join(temporaryFolder('dialecte-gather-'), 'gone')
		const { host } = fakeHost({ refused: 'list' })

		expect(gathered({ root, host })).toEqual({ refusal: 'gh: list refused' })
	})

	it('a link to a subfolder → repository is that subfolder’s real path', () => {
		const subfolder = join(createScratchRepository(), 'sub')
		mkdirSync(subfolder)
		const link = join(temporaryFolder('dialecte-gather-'), 'link')
		symlinkSync(subfolder, link, 'junction')
		const { host } = fakeHost({ open: [] })

		expect(gathered({ root: link, host })).toEqual({
			schema: 1,
			repository: realpathSync.native(subfolder),
			changeRequests: [],
		})
	})
})

/** A valid document of one entry, its single check without a run or a page. */
function validDocument() {
	return {
		schema: 1,
		repository: '/work/repository',
		changeRequests: [
			{
				...TEN,
				queued: false,
				checks: structuredClone(CHECKS_TEN),
			},
		],
	}
}

type Document = ReturnType<typeof validDocument>

const ENTRY = ['changeRequests', 0]
const CHECKS = [...ENTRY, 'checks']
const CHECK = [...CHECKS, 'checks', 0]

/** `target` of the document at `path`, `key` set to `value` (deleted when undefined). */
function changed(params: { path: (string | number)[]; key: string; value: unknown }): Document {
	const document = validDocument()
	const target = params.path.reduce<unknown>(
		(node, step) => (node as Record<string | number, unknown>)[step],
		document,
	) as Record<string, unknown>
	if (params.value === undefined) delete target[params.key]
	else target[params.key] = params.value
	return document
}

describe('the gather schema', () => {
	it('a document with no run, page or change request field missing → no fault', () => {
		expect(faultsOf(validDocument())).toEqual([])
	})

	it.each([
		{ label: 'the document', path: [] },
		{ label: 'an entry', path: ENTRY },
		{ label: 'the checks', path: CHECKS },
		{ label: 'a check', path: CHECK },
	])('an unknown key in $label → a fault at it', ({ path }) => {
		expect(faultsOf(changed({ path, key: 'at', value: 'x' }))).toEqual([
			{ kind: 'unknown-key', path: [...path, 'at'] },
		])
	})

	it.each([
		...['schema', 'repository', 'changeRequests'].map((key) => ({ key, path: [] })),
		...['number', 'url', 'title', 'draft', 'branch', 'base', 'head', 'queued', 'checks'].map(
			(key) => ({ key, path: ENTRY }),
		),
		...['head', 'state', 'failing', 'pending', 'checks'].map((key) => ({ key, path: CHECKS })),
		...['name', 'outcome'].map((key) => ({ key, path: CHECK })),
	])('$key absent at $path → a missing fault', ({ key, path }) => {
		expect(faultsOf(changed({ path, key, value: undefined }))).toEqual([
			{ kind: 'missing', path: [...path, key] },
		])
	})

	it.each([
		{ path: [], key: 'schema', value: 2, kind: 'const' },
		{ path: ENTRY, key: 'number', value: '10', kind: 'type' },
		{ path: ENTRY, key: 'queued', value: 'false', kind: 'type' },
		{ path: CHECKS, key: 'state', value: 'red', kind: 'enum' },
		{ path: CHECK, key: 'outcome', value: 'green', kind: 'enum' },
	])('$key as $value → a $kind fault', ({ path, key, value, kind }) => {
		expect(faultsOf(changed({ path, key, value }))).toEqual([{ kind, path: [...path, key] }])
	})
})
