/** `lot <list> --remove <entry>`: a removal that leaves its list non-empty keeps the list where it sat in lot.json. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { lotCommand } from '../../test/lot-command.ts'
import { initializeRepository, temporaryFolder } from '../../test/scratch-repository.ts'
import { KEY_ORDER_DECLARATION, KEY_ORDER_REMOVALS } from './lot-remove-key-order.constants.ts'

import { describe, expect, it } from 'vitest'

/** A package folder whose lot declaration is `declaration`, written as `lot` writes it. */
function declaredPackage(declaration: unknown): string {
	return initializeRepository({
		root: temporaryFolder('dialecte-lot-remove-order-'),
		files: {
			'package.json': '{}\n',
			'.dialecte/lot.json': `${JSON.stringify(declaration, null, '\t')}\n`,
		},
	})
}

/** The package's lot.json as its top-level entries, in the order the text holds them. */
function entriesOf(root: string): [string, unknown][] {
	return Object.entries(JSON.parse(readFileSync(join(root, '.dialecte', 'lot.json'), 'utf8')))
}

describe('dialecte lot <list> --remove, key order', () => {
	it.each(KEY_ORDER_REMOVALS)(
		'$verb --remove $entry (list stays non-empty) -> the list keeps its place in lot.json',
		async ({ verb, entry, written }) => {
			const root = declaredPackage(KEY_ORDER_DECLARATION)

			const result = await lotCommand({ cwd: root, argv: [verb, '--remove', entry] })

			expect({ exitCode: result.exitCode, entries: entriesOf(root) }).toEqual({
				exitCode: 0,
				entries: Object.entries(written),
			})
		},
	)
})
