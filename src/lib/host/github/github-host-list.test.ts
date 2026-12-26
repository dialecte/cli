/** The GitHub adapter's list of open pull requests: a fake `gh` on the PATH answers as the real one does. */
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { delimiter, join } from 'node:path'

import { temporaryFolder } from '../../../../test/scratch-repository.ts'
import { createGithubHost } from './github-host.ts'

import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(function restoreEnvironment() {
	vi.unstubAllEnvs()
})

/** A `gh` first on the PATH that prints `stdout`, `stderr` and exits `code`; it writes its arguments to `gh.args`. */
function fakeGh(params: { stdout?: string; stderr?: string; code?: number }): string {
	const folder = temporaryFolder('dialecte-fake-gh-list-')
	const script = join(folder, 'gh')
	writeFileSync(join(folder, 'gh.stdout'), params.stdout ?? '')
	writeFileSync(
		script,
		`#!/bin/sh\nprintf '%s\\n' "$@" > '${join(folder, 'gh.args')}'\ncat '${join(folder, 'gh.stdout')}'\nprintf '%s' '${params.stderr ?? ''}' >&2\nexit ${params.code ?? 0}\n`,
	)
	chmodSync(script, 0o755)
	vi.stubEnv('PATH', `${folder}${delimiter}${process.env.PATH ?? ''}`)
	return folder
}

/** What the list read answers, or `{ threw }` so a throw is an assertion failure. */
function listed(root: string): unknown {
	try {
		return createGithubHost().listOpenChangeRequests({ root })
	} catch (error) {
		return { threw: error instanceof Error ? error.message : String(error) }
	}
}

/** One entry as `gh pr list --json` writes it. */
function ghEntry(number: number): Record<string, unknown> {
	return {
		number,
		url: `https://github.test/pull/${number}`,
		title: `feat: ${number}`,
		isDraft: false,
		headRefOid: `head${number}`,
		headRefName: `feat/${number}`,
		baseRefName: 'main',
	}
}

/** The same entry as the host holds it. */
function changeRequest(number: number): Record<string, unknown> {
	return {
		number,
		url: `https://github.test/pull/${number}`,
		title: `feat: ${number}`,
		draft: false,
		head: `head${number}`,
		branch: `feat/${number}`,
		base: 'main',
	}
}

const NOT_THE_LIST = { refusal: expect.stringMatching(/^gh pr list: not the JSON it writes: /) }

describe('createGithubHost: the open change requests', () => {
	it('two listed newest first, one a draft → by number ascending, draft, head and both branches read', () => {
		const stdout = JSON.stringify([
			{ ...ghEntry(10), isDraft: true, baseRefName: 'feat/9' },
			ghEntry(9),
		])
		const root = fakeGh({ stdout })

		expect(listed(root)).toEqual([
			changeRequest(9),
			{ ...changeRequest(10), draft: true, base: 'feat/9' },
		])
	})

	it('a title that is empty → read as empty', () => {
		const root = fakeGh({ stdout: JSON.stringify([{ ...ghEntry(1), title: '' }]) })

		expect(listed(root)).toEqual([{ ...changeRequest(1), title: '' }])
	})

	it('none open → an empty list', () => {
		const root = fakeGh({ stdout: '[]' })

		expect(listed(root)).toEqual([])
	})

	it('the read → gh pr list, open only, one over the limit, the seven fields', () => {
		const root = fakeGh({ stdout: '[]' })
		const log = join(root, 'gh.args')

		const answer = listed(root)
		const args = existsSync(log) ? readFileSync(log, 'utf8').split('\n') : []

		expect([answer, args]).toEqual([
			[],
			[
				'pr',
				'list',
				'--state',
				'open',
				'--limit',
				'101',
				'--json',
				'number,url,title,isDraft,headRefOid,headRefName,baseRefName',
				'',
			],
		])
	})

	it('100 open, the limit → all read', () => {
		const numbers = Array.from({ length: 100 }, (_, index) => index + 1)
		const root = fakeGh({ stdout: JSON.stringify(numbers.map(ghEntry)) })

		expect(listed(root)).toEqual(numbers.map(changeRequest))
	})

	it('101 open → refused whole', () => {
		const numbers = Array.from({ length: 101 }, (_, index) => index + 1)
		const root = fakeGh({ stdout: JSON.stringify(numbers.map(ghEntry)) })

		expect(listed(root)).toEqual({ refusal: 'gh pr list: more than 100 open pull requests' })
	})

	it('gh failing → its refusal', () => {
		const root = fakeGh({ stderr: 'HTTP 502', code: 1 })

		expect(listed(root)).toEqual({ refusal: 'gh pr list: HTTP 502' })
	})

	it.each([
		{ label: 'not JSON', stdout: 'oops' },
		{ label: 'nothing', stdout: '' },
		{ label: 'an object, not an array', stdout: '{}' },
		{ label: 'an array holding a number', stdout: '[1]' },
		{ label: 'an array holding null', stdout: '[null]' },
	])('a text that is $label → refused whole, the text named', ({ stdout }) => {
		const root = fakeGh({ stdout })

		expect(listed(root)).toEqual({ refusal: `gh pr list: not the JSON it writes: ${stdout}` })
	})

	it('a bad text over 80 characters → named up to its 80th', () => {
		const root = fakeGh({ stdout: `${'a'.repeat(80)}${'b'.repeat(20)}` })

		expect(listed(root)).toEqual({
			refusal: `gh pr list: not the JSON it writes: ${'a'.repeat(80)}`,
		})
	})

	it.each([
		{ field: 'number', label: 'missing', value: undefined },
		{ field: 'number', label: 'a text', value: '2' },
		{ field: 'url', label: 'missing', value: undefined },
		{ field: 'url', label: 'empty', value: '' },
		{ field: 'url', label: 'a number', value: 2 },
		{ field: 'title', label: 'missing', value: undefined },
		{ field: 'title', label: 'null', value: null },
		{ field: 'title', label: 'a number', value: 2 },
		{ field: 'isDraft', label: 'missing', value: undefined },
		{ field: 'isDraft', label: 'a text', value: 'false' },
		{ field: 'headRefOid', label: 'missing', value: undefined },
		{ field: 'headRefOid', label: 'empty', value: '' },
		{ field: 'headRefOid', label: 'a number', value: 2 },
		{ field: 'headRefName', label: 'missing', value: undefined },
		{ field: 'headRefName', label: 'empty', value: '' },
		{ field: 'headRefName', label: 'a number', value: 2 },
		{ field: 'baseRefName', label: 'missing', value: undefined },
		{ field: 'baseRefName', label: 'empty', value: '' },
		{ field: 'baseRefName', label: 'a number', value: 2 },
	])('the second entry with $field $label → refused whole, no partial list', ({ field, value }) => {
		const stdout = JSON.stringify([ghEntry(1), { ...ghEntry(2), [field]: value }])
		const root = fakeGh({ stdout })

		expect(listed(root)).toEqual(NOT_THE_LIST)
	})
})
