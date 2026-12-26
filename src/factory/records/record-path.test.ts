/** What a path is: samples a shared note composes with, and samples it refuses. */
import {
	NOTE_DRAFT,
	PRIVATE_REPOSITORIES,
	QUIET_CHECKS,
	TEST_KINDS,
} from './__tests__/test-kinds.constants.ts'
import { composeRecord } from './compose-record.ts'

import { describe, expect, it } from 'vitest'

import type { ComposeRecordResult } from './records.types.ts'

function composedAt(at: string): ComposeRecordResult {
	const body = { title: 'A note', items: [{ text: 'here', at }] }
	const draft = { ...NOTE_DRAFT, body }
	const params = { draft, checks: QUIET_CHECKS }
	return composeRecord({ ...params, registry: TEST_KINDS, repositories: PRIVATE_REPOSITORIES })
}

const COMPOSED_PATHS = [
	'src/a.ts',
	'src/a.ts:12',
	'.github/workflows/ci.yml',
	'.oxlintrc.json',
	'app/(group)/[id]/page.tsx',
	'app/[...slug]/page.tsx',
	'@scope/x/index.ts',
	'a b/c d.ts',
	'docs/Übersicht/é.md',
	'lib/c++/x.cpp',
	'__tests__/a.test.ts',
	'README',
	'a/日本/b.md',
	"it's/a.md",
	'a/$types.d.ts',
	'a/{b}/c',
]

const REFUSED_PATHS = [
	'/etc/a',
	'../a',
	'~/a',
	'a/../b',
	'a/..',
	'..',
	'.',
	'a/./b',
	'./a',
	'a//b',
	'a/',
	'see /etc/a',
	'see `/etc/a`',
	'see "/etc/a"',
	'see (/etc/a)',
	'see [/etc/a',
	'x:/etc/a',
	'file:///etc/a',
	'https://x.y/z',
	'C:\\Users\\a',
	'a,/etc/b',
	'a=/etc/b',
	'a;/b',
	'a|/b',
	'a!/b',
	'a&/b',
	'a#/b',
	'a%/b',
	'a$/b',
	'a./b',
	'…/b',
	'—/Users/b',
	'a –/Users/b',
	'a*/b',
	'a?/b',
	'a ~/b',
	'a ~me/b',
	'~me/b',
	'a~/b',
	' a',
	'a/ b',
	'a /b',
	'a\u202e/b',
	'a\u200b/b',
	'a\n/b',
	'',
	'@/b',
	'a @/b',
	'({/b',
	'+/Users/x/a',
	'-/Users/x/a',
	'_/Users/x/a_',
	'\uFE0F/Users/x/a',
	'\u034F/Users/x/a',
	'\u3164/Users/x/a',
	'..\uFE0F/b',
]

const REFUSAL = {
	ok: false,
	faults: [{ field: 'body.items[0].at', why: 'does not match pattern' }],
}

describe('the path of a record', () => {
	it('T4: the path samples → every composed one composed, every refused one refused', () => {
		const notComposed = COMPOSED_PATHS.filter(function refuses(at) {
			return !composedAt(at).ok
		})
		const notRefused = REFUSED_PATHS.filter(function passes(at) {
			return JSON.stringify(composedAt(at)) !== JSON.stringify(REFUSAL)
		})

		expect({ notComposed, notRefused }).toEqual({ notComposed: [], notRefused: [] })
	})
})
